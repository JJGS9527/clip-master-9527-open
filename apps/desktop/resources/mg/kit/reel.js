/**
 * MGReel —— 「病毒式图文片」场景引擎（Vox2；EarnEdits 那一路的 Viral edits / Storytelling）。横屏、竖屏都画，摆法和镜头按画幅走。
 *
 * 页面里这么用（和 lyric.js 同一个路子）：
 *   <script src="kb-mg://lib/mg/kit/reel.js"></script>
 *   <script>MGReel.mount(MG.params.reel)</script>
 *
 * 和别的 kit 一样画在一张铺满画面的 canvas 上，登记 MG.onRender —— 画面只由时间决定，
 * 逐帧渲染和预览抽帧一致。
 *
 * ## 为什么要有这一层（和时间线上的 fx-reel-* 的分工）
 *
 * 这个风格的信息**不在单个效果里，在层与层的关系里**：底在缓推、中景物件在反向漂、
 * 大字一边放大一边变淡、**前景的云遮住中景的物件**、甩镜时近处的东西比远处的走得快。
 * 时间线上的效果各自只认识自己那一条片段，做不出父子和遮挡。
 *
 * 所以这里做成一个场景：一个镜头表 + 五层父子 + 一组元件，整段渲成一条视频片段上时间线。
 * 时间线那边的 fx-reel-* 留给「给已有画面补一层」的场合（马克笔高亮、底衬条、甩镜进出）。
 *
 * ## 镜头语法（逐帧看出来的）
 *
 * 样本：参考/视频风格/NVIDIA just challenged the interface itself（49 秒 / 1467 帧 / 29.97fps），
 * 每个真切点前后 24 帧都看过。
 *
 * - **一拍二**：动画是 15fps 放在 29.97 的容器里，每张画面停两帧。运动段里相邻帧的差值是
 *   「15、0.1、18、0.1、19、0.1…」这样大小交替，全片 34% 的帧和上一帧一模一样 ——
 *   AE 里 Posterize Time 那种一顿一顿的质感，平滑插值反而不像。koma 默认 15。
 * - **镜头之间是硬切**，离开的那一镜不做出场动画。
 * - **大的衔接靠镜头运动，不靠转场效果**：开场 0.4–1.3 秒是一记竖向甩镜 —— 电脑和云一起
 *   加速冲出画面上沿，镜头穿过一整片天空（带纵向拖影），草地从下面升上来、标题浮现。trans='whip'。
 *   （之前把这一段读成「每 4 帧一闪的频闪」，是场景检测把一拍二的跳帧当成了切点 —— 读错了。）
 * - **新镜头的主角在切点后 4–8 帧内进场**：从下方大尺寸飞入、边升边缩边转正（手机，enter='fly'），
 *   从侧面带倾斜飞入落位（标签卡，fly + from='left'），逐字打出（YOU TALK 约 2 帧一个字母，'type'），
 *   逐词出现（约 5 帧一个词，'words'），方块数字 2 帧一个（tiles 自带），由虚变实（'blur'）。
 * - 少数切点前插 2 帧纯黑（trans='blink'）。
 * - 物件自己慢转（扑克牌 1.5 秒转十来度，spin）。
 * - 真切点 13 个、14 个镜头，平均 3.5 秒一镜（最短 1.5、最长 6.0）。
 *
 * ## 镜头怎么动（从 EarnEdits / Vox / Instagram 那几套 AE 教程里学来的，这一套的核心）
 *
 * 第一版把镜头做成「每镜一个匀速的小推拉」，实拍那条路上还叠了手持微晃 —— 用户一看就说不对：
 * 人家的镜头不是在晃，是**跟着画面里的重点在推、在摇**。把教程逐段听完，做法是一致的：
 *
 * - 摄像机挂在一串空对象（Null）上，**每个新动作复制一个 Null、把上一个挂到它下面** ——
 *   动作是一层层叠上去的，下一个可以在上一个还没停稳时就开始（重叠 10–30 帧）。这里的 beats 就是那串 Null。
 * - 每个动作都**冲着下一个要讲的东西去**：旁白说到哪个元件，镜头就推 / 摇到哪个元件，
 *   元件在镜头落点那里进场（AE 的 Center In View）。Instagram 那条：右摇到舞台照 → 上摇到「5x Grammys」
 *   → 拉远看「$400M」→ 推到专辑封面。元件可以摆在画外（x / y 超出 0–1），镜头摇过去才看得见。
 * - 速度曲线「起步很快、收尾很慢」：AE 里把速度峰值往左拖（影响力 90/65、100/60），
 *   一记 0.7–1 秒，前一半走完九成路，后一半慢慢落稳；落稳之后也不死，还在极慢地推（drift）。
 * - 推近一档一档来：100 → 110 → 停 → 120（俄语那套第二场），可以顺带转一两度。
 * - 大段落之间：一记加速推进，**在速度最快的那一帧切**，下一镜接着冲、再减速落位（trans='push'）；或者甩镜。
 * - 抖动只是成片最后一层极轻的 wiggle（1 Hz、5–10 px），默认关 —— 它不是运镜。
 * - 帧率压到 15–16（EarnEdits 合成直接设 16fps，Vox 那套 Posterize Time 16），快的动作带运动模糊。
 *
 * ## 层级
 *
 *   cam（镜头：整屏变换，默认 focus 聚焦跟拍）
 *     ├─ bg   底（×0.35）：真实材质照片或程序生成的天空 / 绒布 / 桌垫 / 纸
 *     ├─ mid  中景（×1.0）：物件、标签卡、设备样机
 *     ├─ fg   前景（×1.7）：大字、方块数字、签名、底衬条
 *     └─ over 遮挡层（×2.2）：前景的云 / 纸片，画在所有东西上面 —— 「前景云遮住中景物件」靠它
 *   最上面统一盖颗粒和暗角（整屏，不跟镜头走）。
 *
 * 近的层倍率大：镜头推近时前景放大得比底多，甩镜时前景走得比底快 —— 这就是视差。
 *
 * ## 参数 MG.params.reel
 *
 *   look     配色与质感档（见 LOOKS）
 *   seed     随机种子（同一个种子 = 同一套随机，改文案不换脸）
 *   koma     一拍几：15 = 一拍二（默认，参考片就是）/ 0 = 每帧都动
 *   grain / vignette / smear  颗粒、暗角、甩镜拖影（0 = 关）
 *   safe     安全区 { top, bottom }（画面高的比例）：字、物件、标签卡待在里面，镜头推近也不压进去。
 *            bottom = 字幕带上沿往上一点（make_reel_scene 按时间线上的字幕算好传进来）；不传 = 整个画面
 *   assetAspect  { 素材名: 高 / 宽 }：贴纸的真实比例（make_reel_scene 抠图时量的），镜头取景在图加载之前就要用
 *   shots: [{
 *     d: 这镜多长（秒；不给按 3，实测平均 3.5）
 *     bg: { kind: 'sky'|'velvet'|'mat'|'paper'|'card'|'asset', asset: '素材名', tint: '#rrggbb' }
 *     cam: { move: 'focus'（默认）| 'push'|'pull'|'drift'|'rise'|'orbit'|'still', ... }
 *       focus 聚焦跟拍：按元件进场的先后，一个一个推 / 摇过去框住它（见 focusPlan）。
 *         beats: [{ at 秒, to 元件序号 | { x, y }, zoom, dur, center, rot, ease }]   不给就按元件自动排
 *         step 每拍推近多少（0.1）、center 把目标往画面中心拉多少（0.6）、drift 两拍之间的慢推（每秒 0.012）、
 *         tilt 每拍顺带转几度（1）、blur 运动模糊快门（0.5）、wiggle 极轻的手持（px@1080，默认 0 = 关）/ wiggleHz、
 *         open 开场那一推（默认开）
 *       其余是老的匀速小运动：amount 0.03–0.08、dir 1|-1。没有重点可跟、只要底慢慢动时用
 *     trans: 'cut'（默认）| 'whip'（甩镜进来，上一镜最后 0.3 秒同方向加速甩出）| 'push'（推镜穿越：上一镜加速推进、
 *            在最快的那一帧切，这一镜接着冲进来再落稳）| 'blink'（先黑 2 帧）| 'white'
 *     whipDir: 'up'（默认：画面往上走，从下面甩进来）| 'down' | 'left' | 'right'
 *     whipSec: 甩进来用多久（默认 0.8）
 *     items: [{ kind, layer, ... }]   见 COMPS
 *   }]
 *
 * 元件 kind：title 粗描边立体字 / tiles 方块数字 / sign 手写签名 / sticker 物件贴纸 /
 *           label 标签卡 / band 底衬条 / cloud 前景云。
 * 元件公共字段：layer 'bg'|'mid'|'fg'|'over'（默认 fg，cloud 默认 over）、x / y（0–1）、size、rot、
 *           enter 'pop'|'fly'|'rise'|'blur'|'type'|'words'|'none'、from（fly 从哪边来）、
 *           inSec、delay、grow（整段持续放大量）、spin（整段自转度数）、charSec / wordSec（打字快慢）、
 *           safe: false（这个元件不管安全区，比如故意压在底边的装饰）。
 * 贴纸：w（默认 0.46 个画面宽）、maxH（默认最高 0.42 个画面高）、frame:'print'（照片卡）。
 * 标题：strokeWidth（外描边，字号的比例；默认英文 0.17、中文 0.1）、depth（立体厚度，默认 0.06–0.07）。
 *
 * 第二版（让画面丰富起来）：
 * - 元件：mark 手绘圈注 / arrow 箭头 / stamp 印章 / counter 数字滚动 / badge 涨跌徽章 / bars 柱状 / line 折线 / compare 对比条 /
 *   doc 新闻卡 / map 地图（MGKit.geo，合规画法）/ rain 撒钱金币雨 / icons 成组小图标；文案里 ==词== 荧光笔、~~词~~ 删除线（markAt）。
 * - 元件公共字段：out 出场 + outAt / outSec（镜内换图）、idle 待机动作、treat 调色、sfx（false 不出声 / 换 id）。
 * - 贴纸：cut 白色模切边（px@1080，配色档默认）、tape 胶带、pin 图钉、照片卡卷角投影。
 * - 参数：grade 统一调色（见 TREATS）、sfx / sfxGain 自动音效（sfxPlan，挂载时登记 MG.sfx）。
 * - 过渡：zoomin 推进物件（shot.from）/ tear 撕纸 / page 翻页。
 * - 抽帧：__mgExtra.sampleTimes 每镜 3 张（进场 / 运动中 / 停稳），sampleSets 按镜分组。
 *
 * 第三版（风格 ≠ 模板）：上面的镜头语法只取自 NVIDIA 一条参考片，照着做出来条条一个样。
 * 对着七条参考片补了「每镜都能换」的东西 —— 构图由工具层（reelSceneTools 的 frame）摆，引擎这边补：
 * - 大字字型 face：block 粗描边立体字（默认）/ flat 粗黑平涂 / serif 衬线 / script 手写 / mono 打字机 / boxed 实心底块（border:true 加虚线框）；
 * - 底：burst 放射光芒 / ripple 同心波纹 / grid 方格纸 / split 上下两色 / chalk 黑板 / spot 聚光舞台；
 * - 程序生成的底按镜换随机（以前全片共用一个种子，每镜的天空、绒毛一模一样）。
 *
 * 第四版（大画布 + 真材质）：一镜几组摆到画外，镜头按旁白在组之间摇；底默认用随包的真实纸 / 木 / 布 / 石材质，按真宽量字、查切字 / 压脸。
 *
 * 第五版（镜头连续 + 丰富呈现）：
 * - 两镜合成的过渡：前景划过、穿越物件、虚焦、匹配剪、画中画拉出、切片、碎裂、万物生长、盖上、圆形展开、旋转甩、穿云、色块、故障、漏光、翻转；
 * - 物件二十四种入场 + 十五种自身动画（扇形展开 / 叠高 / 炸开 / 扫光 / 横穿…），设备屏幕，near 前景虚焦道具；
 * - 景深 / 移焦、冲击震动、跳推 / 甩摇、希区柯克变焦、整镜歪；视频能当底、照片卡贴纸和屏幕内容；
 * - grow 的静态照片底自动用 Depth Anything V2 按真实景物分层，近处先长、天空最后；失败时网格兜底；
 * - 工具层增加扇形铺开 / 叠放 / 环绕 / 纵深队列 / 调查板 / 设备主屏 / 密集拼贴，共十九种构图。
 *
 * 加元件 / 加底 / 加目录项的时候：TS 侧的 shared/reelScene.ts 要同步加一条（自检
 * tmp-audit/reel-scene-check.cjs 会比对两边，少了会报错）。
 */
; (() => {
  'use strict'
  if (window.MGReel) return

  // ── 小工具 ──────────────────────────────────────────────────────

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
  const clamp01 = (v) => clamp(v, 0, 1)
  const lerp = (a, b, t) => a + (b - a) * t
  const TAU = Math.PI * 2
  /** 确定性伪随机：同一个 (seed, i, salt) 永远同一个值 */
  const rnd = (seed, i, salt) => {
    const x = Math.sin((seed % 100000) * 0.0001 + (i + 1) * 12.9898 + (salt + 1) * 78.233) * 43758.5453
    return x - Math.floor(x)
  }
  const rsym = (seed, i, salt) => rnd(seed, i, salt) * 2 - 1
  const E = {
    out: (t) => 1 - (1 - clamp01(t)) ** 3,
    in: (t) => clamp01(t) ** 3,
    expo: (t) => (clamp01(t) >= 1 ? 1 : 1 - 2 ** (-9 * clamp01(t))),
    back: (t, k) => {
      const c = k === undefined ? 1.7 : k
      const p = clamp01(t) - 1
      return 1 + (c + 1) * p ** 3 + c * p ** 2
    },
    /** 弹簧：冲过头、来回弹两三下停住（弹跳入场） */
    elastic: (t) => {
      const x = clamp01(t)
      if (x <= 0 || x >= 1) return x
      return 2 ** (-10 * x) * Math.sin((x * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1
    },
    /** 缓入缓出（smoothstep） */
    smooth: (t) => {
      const x = clamp01(t)
      return x * x * (3 - 2 * x)
    }
  }
  const hex2rgb = (hex) => {
    const raw = String(hex || '').replace('#', '')
    if (raw.length !== 3 && raw.length !== 6) return [0, 0, 0]
    const p =
      raw.length === 3
        ? raw.split('').map((c) => parseInt(c + c, 16))
        : [raw.slice(0, 2), raw.slice(2, 4), raw.slice(4, 6)].map((c) => parseInt(c, 16))
    return [p[0] | 0, p[1] | 0, p[2] | 0]
  }
  const rgba = (hex, a) => {
    const c = hex2rgb(hex)
    return `rgba(${c[0]},${c[1]},${c[2]},${clamp01(a)})`
  }
  const mix = (a, b, t) => {
    const x = hex2rgb(a)
    const y = hex2rgb(b)
    const to = (v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')
    return `#${to(lerp(x[0], y[0], t))}${to(lerp(x[1], y[1], t))}${to(lerp(x[2], y[2], t))}`
  }
  /**
   * 把 (fx, fy) 这一点搬到 (tx, ty)、绕它缩放 s、转 rotDeg 度的整屏变换 [a, b, c, d, e, f]（ctx.setTransform 的那六个数）。
   * 第五版两镜合成的过渡都用它：推进物件、匹配剪对齐主体、画中画从屏幕里拉出、旋转甩。
   */
  function matMap(fx, fy, tx, ty, s, rotDeg) {
    const r = ((rotDeg || 0) * Math.PI) / 180
    const a = Math.cos(r) * s
    const b = Math.sin(r) * s
    const c = -Math.sin(r) * s
    const d = Math.cos(r) * s
    return [a, b, c, d, tx - (a * fx + c * fy), ty - (b * fx + d * fy)]
  }

  // ── 真实深度分层（Depth Anything V2 的 8 位近度图）──────────────
  // 和 packages/preview-engine/src/growLayers.ts 同一套纯算法；下面的自检用固定 fixture 逐字节比两边，防止日后漂移。
  const GROW_BINS = 48
  const GROW_REF_SEC = 1.15

  /** 多阈值 Otsu：把近度直方图分成 k 类，返回 k−1 个切点。 */
  function otsuCuts(hist, k) {
    const n = hist.length
    let tot = 0
    for (let i = 0; i < n; i += 1) tot += hist[i]
    if (k <= 1 || tot <= 0) return []
    const P = new Float64Array(n + 1)
    const S = new Float64Array(n + 1)
    for (let i = 0; i < n; i += 1) {
      const p = hist[i] / tot
      P[i + 1] = P[i] + p
      S[i + 1] = S[i] + p * i
    }
    const score = (a, b) => {
      const w = P[b] - P[a]
      if (w <= 1e-12) return 0
      const m = S[b] - S[a]
      return (m * m) / w
    }
    const best = []
    const arg = []
    for (let c = 0; c <= k; c += 1) {
      best.push(new Float64Array(n + 1).fill(-Infinity))
      arg.push(new Int32Array(n + 1))
    }
    best[0][0] = 0
    for (let c = 1; c <= k; c += 1) {
      for (let b = c; b <= n; b += 1) {
        let bv = -Infinity
        let ba = c - 1
        for (let a = c - 1; a < b; a += 1) {
          const prev = best[c - 1][a]
          if (prev === -Infinity) continue
          const v = prev + score(a, b)
          if (v > bv) {
            bv = v
            ba = a
          }
        }
        best[c][b] = bv
        arg[c][b] = ba
      }
    }
    const starts = []
    let b = n
    for (let c = k; c >= 1; c -= 1) {
      const a = arg[c][b]
      starts.push(a)
      b = a
    }
    return starts.sort((x, y) => x - y).slice(1)
  }

  /**
   * 近度图 → 景物块：顶边相连的 0 是天空；其余多阈值 Otsu 分带；每带做 8 连通；小块并回邻块；近 → 远，天空最后。
   * 返回 { w, h, labels, elems }，labels 的值就是 elems 下标。
   */
  function growLayersFromNearness(near, w, h, opts) {
    const o = opts || {}
    const total = w * h
    const wantBands = Math.round(clamp(o.bands === undefined ? 4 : o.bands, 2, 6))
    const minArea = clamp(o.minArea === undefined ? 0.006 : o.minArea, 0, 0.2)
    const maxElems = Math.round(clamp(o.maxElems === undefined ? 14 : o.maxElems, 2, 16))
    if (total <= 0) return { w, h, labels: new Uint8Array(0), elems: [] }

    // ① 天空：近度 0、四连通到顶边；不足整张 1% 就不认作天空。
    const sky = new Uint8Array(total)
    const queue = new Int32Array(total)
    let qh = 0
    let qt = 0
    for (let x = 0; x < w; x += 1) {
      if (near[x] === 0) {
        sky[x] = 1
        queue[qt++] = x
      }
    }
    while (qh < qt) {
      const p = queue[qh++]
      const x = p % w
      const y = (p - x) / w
      if (x > 0 && !sky[p - 1] && near[p - 1] === 0) {
        sky[p - 1] = 1
        queue[qt++] = p - 1
      }
      if (x + 1 < w && !sky[p + 1] && near[p + 1] === 0) {
        sky[p + 1] = 1
        queue[qt++] = p + 1
      }
      if (y > 0 && !sky[p - w] && near[p - w] === 0) {
        sky[p - w] = 1
        queue[qt++] = p - w
      }
      if (y + 1 < h && !sky[p + w] && near[p + w] === 0) {
        sky[p + w] = 1
        queue[qt++] = p + w
      }
    }
    if (qt < total * 0.01) sky.fill(0)

    // ② 近度分带（近的 band=0，天空 band=bands）。
    const hist = new Float64Array(GROW_BINS)
    for (let p = 0; p < total; p += 1) if (!sky[p]) hist[(near[p] * GROW_BINS) >> 8] += 1
    let filled = 0
    for (let i = 0; i < GROW_BINS; i += 1) if (hist[i] > 0) filled += 1
    const bands = Math.max(1, Math.min(wantBands, filled))
    const cuts = bands > 1 ? otsuCuts(hist, bands) : []
    const bandOfBin = new Uint8Array(GROW_BINS)
    for (let i = 0; i < GROW_BINS; i += 1) {
      let c = 0
      for (const cut of cuts) if (i >= cut) c += 1
      bandOfBin[i] = bands - 1 - c
    }
    const band = new Uint8Array(total)
    for (let p = 0; p < total; p += 1) band[p] = sky[p] ? bands : bandOfBin[(near[p] * GROW_BINS) >> 8]

    // ③ 同一带里的 8 连通块（确定性并查集：小 root 永远当父）。
    const parent = new Int32Array(total)
    for (let p = 0; p < total; p += 1) parent[p] = p
    const find = (p0) => {
      let p = p0
      let r = p
      while (parent[r] !== r) r = parent[r]
      while (parent[p] !== r) {
        const next = parent[p]
        parent[p] = r
        p = next
      }
      return r
    }
    const union = (a, b) => {
      const ra = find(a)
      const rb = find(b)
      if (ra === rb) return
      if (ra < rb) parent[rb] = ra
      else parent[ra] = rb
    }
    for (let y = 0; y < h; y += 1) {
      const row = y * w
      for (let x = 0; x < w; x += 1) {
        const p = row + x
        const bb = band[p]
        if (x > 0 && band[p - 1] === bb) union(p, p - 1)
        if (y > 0) {
          const up = p - w
          if (band[up] === bb) union(p, up)
          if (x > 0 && band[up - 1] === bb) union(p, up - 1)
          if (x + 1 < w && band[up + 1] === bb) union(p, up + 1)
        }
      }
    }
    const compOf = new Int32Array(total)
    const rootId = new Map()
    const compArea = []
    const compBand = []
    for (let p = 0; p < total; p += 1) {
      const r = find(p)
      let id = rootId.get(r)
      if (id === undefined) {
        id = compArea.length
        rootId.set(r, id)
        compArea.push(0)
        compBand.push(band[p])
      }
      compOf[p] = id
      compArea[id] += 1
    }

    // ④ 大块留下；其余由留下的邻块四连通长进去（最多 16 块）。
    const byArea = compArea.map((_, i) => i).sort((a, b) => compArea[b] - compArea[a] || a - b)
    const keep = byArea.filter((c) => compArea[c] >= minArea * total).slice(0, maxElems)
    if (!keep.length) keep.push(byArea[0])
    const kept = new Int32Array(compArea.length).fill(-1)
    keep.forEach((c, k) => {
      kept[c] = k
    })
    const owner = new Int32Array(total)
    for (let p = 0; p < total; p += 1) owner[p] = kept[compOf[p]]
    qh = 0
    qt = 0
    for (let p = 0; p < total; p += 1) {
      if (owner[p] < 0) continue
      const x = p % w
      if ((x > 0 && owner[p - 1] < 0) || (x + 1 < w && owner[p + 1] < 0) || (p >= w && owner[p - w] < 0) || (p + w < total && owner[p + w] < 0)) queue[qt++] = p
    }
    while (qh < qt) {
      const p = queue[qh++]
      const own = owner[p]
      const x = p % w
      if (x > 0 && owner[p - 1] < 0) {
        owner[p - 1] = own
        queue[qt++] = p - 1
      }
      if (x + 1 < w && owner[p + 1] < 0) {
        owner[p + 1] = own
        queue[qt++] = p + 1
      }
      if (p >= w && owner[p - w] < 0) {
        owner[p - w] = own
        queue[qt++] = p - w
      }
      if (p + w < total && owner[p + w] < 0) {
        owner[p + w] = own
        queue[qt++] = p + w
      }
    }

    // ⑤ 每块统计；⑥ 近 → 远，天空最后。
    const n = keep.length
    const sum = new Float64Array(n)
    const cnt = new Float64Array(n)
    const bx0 = new Int32Array(n).fill(w)
    const by0 = new Int32Array(n).fill(h)
    const bx1 = new Int32Array(n).fill(-1)
    const by1 = new Int32Array(n).fill(-1)
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const p = y * w + x
        const own = owner[p]
        if (own < 0) continue
        sum[own] += near[p]
        cnt[own] += 1
        if (x < bx0[own]) bx0[own] = x
        if (x > bx1[own]) bx1[own] = x
        if (y < by0[own]) by0[own] = y
        if (y > by1[own]) by1[own] = y
      }
    }
    const raw = keep
      .map((c, k) => ({ k, sky: compBand[c] === bands, near: cnt[k] ? sum[k] / cnt[k] : 0, x0: bx0[k], y0: by0[k], x1: bx1[k], y1: by1[k], area: cnt[k] / total }))
      .filter((e) => e.x1 >= e.x0)
    raw.sort((a, b) => Number(a.sky) - Number(b.sky) || b.near - a.near || b.area - a.area)
    const rank = new Int32Array(n).fill(255)
    raw.forEach((e, i) => {
      rank[e.k] = i
    })
    const labels = new Uint8Array(total)
    for (let p = 0; p < total; p += 1) labels[p] = owner[p] >= 0 ? rank[owner[p]] : 255
    const elems = raw.map((e, i) => ({ id: i, sky: e.sky, near: Math.round(e.near * 10) / 10, x0: e.x0, y0: e.y0, x1: e.x1, y1: e.y1, area: Math.round(e.area * 10000) / 10000 }))
    return { w, h, labels, elems }
  }

  /** 每块何时升、升多远（elems 已按近 → 远）。 */
  function growSchedule(topPx, frameH, growSec, opts) {
    const o = opts || {}
    const n = topPx.length
    if (!n) return []
    const H = Math.max(1, frameH)
    const g = Math.max(0.05, growSec)
    const speed = clamp(o.speed === undefined ? 1 : o.speed, 0.25, 4)
    const scale = clamp(Math.sqrt(g / GROW_REF_SEC), 0.7, 1.4)
    const travel = topPx.map((y) => Math.max(1, H - y + H * 0.02))
    const dur = travel.map((d) => (clamp(0.22 + 0.45 * (d / H), 0.25, 0.75) * scale) / speed)
    const rank = topPx.map((_, i) => (o.order === 'far' ? n - 1 - i : i))
    let stagger = Infinity
    for (let i = 0; i < n; i += 1) if (rank[i] > 0) stagger = Math.min(stagger, (g - dur[i]) / rank[i])
    if (!Number.isFinite(stagger)) stagger = 0
    stagger = Math.max(0, stagger)
    return topPx.map((_, i) => {
      const start = rank[i] * stagger
      return { start, dur: Math.max(0.04, Math.min(dur[i], g - start)), travel: travel[i] }
    })
  }

  /** age 秒时这块离原位还有多少像素；没开始 = null、落定 = 0、三次缓出。 */
  function growOffsetAt(t, age) {
    if (age < t.start) return null
    const u = (age - t.start) / Math.max(1e-6, t.dur)
    if (u >= 1) return 0
    const r = 1 - u
    return t.travel * r * r * r
  }

  /**
   * 字号按**画面宽**收一次。
   *
   * 元件的 size 都是「画面高的比例」（和别的 kit 一致），可中文一行的宽度受的是画面宽的限制：
   * 竖屏 9:16 下 size=0.085×H 等于 0.15×W，一行只放得下 6 个字。写「在 COMPUTEX」这种
   * 就直接出血（出图台第一版第 3 镜左右都被切）。英文参考片碰不到这个坑，中文必踩。
   *
   * 只收字号不折行：这个风格的标题就该是一两行大字，折成三行就不是这个风格了。要多行用 | 分。
   */
  function fitText(ctx, lines, size, maxW, font, extraEm, family) {
    let widest = 0
    for (const line of lines) {
      ctx.font = `${font} ${size.toFixed(1)}px ${family || BLOCK_FAMILY}`
      widest = Math.max(widest, ctx.measureText(line).width)
    }
    // extraEm：描边、立体厚度往外占的那一圈（按字号算）——量宽时一起算，不然字本身装下了、描边出了血
    const need = widest + size * (Number(extraEm) || 0)
    if (need <= maxW || widest <= 0) return size
    return Math.max(4, size * (maxW / need))
  }

  /** 一段字里中日韩字占多少（0–1）：中文笔画密，描边要比英文细 */
  function cjkShare(text) {
    let cjk = 0
    let all = 0
    for (const ch of String(text || '')) {
      if (/\s|\|/.test(ch)) continue
      all += 1
      if (/[\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(ch)) cjk += 1
    }
    return all ? cjk / all : 0
  }

  /**
   * 粗描边立体字的描边宽度（字号的比例）。
   *
   * 第一版按英文参考片定的：外描边 0.17、内描边 0.06 个字号。中文一上去就糊 —— 描边是骑在轮廓上画的，
   * 往外长 0.085 个字号，「掌握」「愿意」「美」这种字笔画之间的缝全被填满，内描边和字同色时（crimson）字还被加粗一圈，
   * 用户原话「字的描边太大了，笔画都连在一起了」。中文按占比收到外 0.1、内 0.03：缝里填的是深色外描边，
   * 字的笔画还是一笔一笔分得开的。立体感交给后面那层实心厚度（往右下叠出来的块），不靠描边的粗。
   * strokeWidth / depth 可以在元件上手写覆盖。
   */
  function titleMetrics(it, text) {
    const cjk = cjkShare(text)
    const num = (v, def, lo, hi) => (v === undefined || v === null || !Number.isFinite(Number(v)) ? def : clamp(Number(v), lo, hi))
    const face = TITLE_FACES[it && it.face] || TITLE_FACES.block
    // 只有粗描边立体字默认带描边和厚度；别的字型默认没有（手写 strokeWidth / depth 照样认）
    const outer = num(it.strokeWidth, face.stroke ? lerp(0.17, 0.1, cjk) : face.thin || 0, 0, 0.3)
    return {
      cjk,
      outer,
      inner: face.stroke ? Math.min(outer * 0.6, lerp(0.06, 0.03, cjk)) : 0,
      depth: num(it.depth, face.depth ? lerp(0.07, 0.06, cjk) : 0, 0, 0.2),
      /** 实心底块：块比字往外多出去多少（字号的倍数，左右各一份） */
      pad: face.box ? 0.42 : 0
    }
  }

  const BLOCK_FAMILY = '"Arial Black","Microsoft YaHei",sans-serif'
  /**
   * 大字的字型（title 的 face）。
   *
   * 第一版的大字只有一种（粗描边立体字，「这个风格的标题全是它」）—— 那是照 NVIDIA 一条参考片做的。
   * 把七条参考片排开看，一条片子里大字通常有两三种「声音」轮着用：粗黑平涂的整句（Ozempic、Chanel）、
   * 衬线的人名 / 年代（高跟鞋、法拉利）、手写的一句感慨（「just got a new competitor」「Billion Dollars」）、
   * 打字机等宽的整屏大字（「that's How one insult」）、黑块 / 红块上的白字（「2019」「IT CREATES IT」）。
   * 风格是「这几种字型 + 一两个强调色」这套规矩，不是每镜都用同一种字。
   */
  const TITLE_FACES = {
    block: { name: '粗描边立体字', family: BLOCK_FAMILY, weight: '', stroke: true, depth: true },
    flat: { name: '粗黑平涂', family: BLOCK_FAMILY, weight: '900', shadow: 0.38 },
    serif: { name: '衬线', family: 'Georgia,"Times New Roman","SimSun","Songti SC",serif', weight: '700', shadow: 0.32, thin: 0.03 },
    script: { name: '手写', family: '"Segoe Script","Brush Script MT","KaiTi","STKaiti","Kaiti SC",cursive', weight: 'italic 600', shadow: 0.3 },
    mono: { name: '打字机', family: 'Consolas,"Courier New","DengXian","Microsoft YaHei",monospace', weight: '700', shadow: 0.18 },
    boxed: { name: '实心底块', family: BLOCK_FAMILY, weight: '900', box: true },
    // 第七版：空心描边大字（压在物件上也不挡住物件；「SAY」那种，进场时每个字先实心闪一帧）
    outline: { name: '空心描边', family: BLOCK_FAMILY, weight: '900', outline: true }
  }
  const TITLE_FACE_KEYS = Object.keys(TITLE_FACES)

  /** 物件贴纸默认占画面宽多少（第一版 0.34，用户嫌「素材有一点点小」） */
  const STICKER_W = 0.46
  /** 贴纸最高占画面高多少：瘦高的图（瓶子、人）按宽放会顶天立地 */
  const STICKER_MAX_H = 0.42

  /**
   * 贴纸画多大：宽 = w × 画面宽，高按图的比例（图还没加载就用 make_reel_scene 量好的比例 __aspect）；
   * 太高的按 maxH 等比收。itemBox（镜头取景）和 draw 用同一个口径，不然镜头框住的和画出来的对不上。
   */
  function stickerSize(it, W, H, img) {
    let w = W * (Number(it.w) > 0 ? Number(it.w) : STICKER_W)
    const aspect = img && img.width > 0 && img.height > 0 ? img.height / img.width : Number(it.__aspect) > 0 ? Number(it.__aspect) : 1.25
    let h = w * aspect
    const maxH = H * (Number(it.maxH) > 0 ? Number(it.maxH) : STICKER_MAX_H)
    if (h > maxH) {
      w *= maxH / h
      h = maxH
    }
    return { w, h }
  }

  /** 一行字逐字的宽度和（打字要一个字一个字露，整行 measureText 和逐字加起来差几个像素会抖） */
  function lineWidth(ctx, line) {
    let w = 0
    for (const ch of line) w += ctx.measureText(ch).width
    return w
  }

  /** 一行字按字铺开：返回 [字, 左边 x]。对齐按逐字宽度和算，打字过程中已出的字不会挪位置 */
  function layoutChars(ctx, line, x, align) {
    const arr = [...line]
    const total = lineWidth(ctx, arr)
    let cx = align === 'left' ? x : align === 'right' ? x - total : x - total / 2
    const out = []
    for (const ch of arr) {
      const w = ctx.measureText(ch).width
      out.push([ch, cx])
      cx += w
    }
    return out
  }

  /** 圆角矩形路径 */
  function rr(ctx, x, y, w, h, r) {
    const k = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2))
    ctx.beginPath()
    ctx.moveTo(x + k, y)
    ctx.arcTo(x + w, y, x + w, y + h, k)
    ctx.arcTo(x + w, y + h, x, y + h, k)
    ctx.arcTo(x, y + h, x, y, k)
    ctx.arcTo(x, y, x + w, y, k)
    ctx.closePath()
  }

  // ── 行内标记 / 数字格式 ─────────────────────────────────────────

  /**
   * 文案里的行内标记（和 MGKit.collage 一个写法）：==词== 荧光笔划过、~~词~~ 删除线。
   * 按 | 分行、每行去掉首尾空白（和排版同一个口径），返回每行的纯文本 + 标记在这一行里的区间（按字算，[from, to)）。
   * 排版、打字露几个字、量宽，全按纯文本算 —— 标记符号本身不占位置。
   */
  function markLines(text) {
    const out = []
    for (const raw of String(text || '').split('|')) {
      const chars = []
      const marks = []
      let open = null
      const arr = [...raw]
      for (let i = 0; i < arr.length; i += 1) {
        const two = arr[i] + (arr[i + 1] || '')
        if (two === '==' || two === '~~') {
          const kind = two === '==' ? 'hl' : 'strike'
          if (open && open.kind === kind) {
            if (chars.length > open.from) marks.push({ from: open.from, to: chars.length, kind })
            open = null
          } else if (!open) open = { from: chars.length, kind }
          i += 1
          continue
        }
        chars.push(arr[i])
      }
      // 首尾空白去掉，区间跟着挪
      let lead = 0
      while (lead < chars.length && /\s/.test(chars[lead])) lead += 1
      let end = chars.length
      while (end > lead && /\s/.test(chars[end - 1])) end -= 1
      const line = chars.slice(lead, end).join('')
      if (!line) continue
      const n = end - lead
      out.push({
        text: line,
        marks: marks
          .map((m) => ({ kind: m.kind, from: clamp(m.from - lead, 0, n), to: clamp(m.to - lead, 0, n) }))
          .filter((m) => m.to > m.from)
      })
    }
    return out
  }
  /** 去掉行内标记的纯文本行（排版 / 量宽用） */
  const plainLines = (text) => markLines(text).map((l) => l.text)

  /**
   * 中文大数：12800 → 1.3万，128000000 → 1.28亿，1.28e12 → 1.28万亿（和 MGKit.finance.count 的 zh 一个口径）。
   * decimals 不给按档位默认（万 1 位、亿 / 万亿 2 位、个位 0 位）；去掉多余的 0（1.00亿 → 1亿），滚动时不会一会儿两位一会儿一位地跳。
   */
  function zhNum(v, decimals) {
    const a = Math.abs(v)
    const sign = v < 0 ? '-' : ''
    const fix = (x, d) => {
      const s = x.toFixed(d)
      return d > 0 ? s.replace(/\.?0+$/, '') : s
    }
    if (a >= 1e12) return `${sign}${fix(a / 1e12, decimals ?? 2)}万亿`
    if (a >= 1e8) return `${sign}${fix(a / 1e8, decimals ?? 2)}亿`
    if (a >= 1e4) return `${sign}${fix(a / 1e4, decimals ?? 1)}万`
    return `${sign}${fix(a, decimals ?? 0)}`
  }
  /** 数字 → 显示文字：zh 中文大数、decimals、千分位、prefix / suffix、sign（正数带 +） */
  function fmtNumber(v, o) {
    const q = o || {}
    const d = Number.isFinite(Number(q.decimals)) ? clamp(Math.round(Number(q.decimals)), 0, 4) : undefined
    let s = q.zh
      ? zhNum(v, d)
      : Number(v).toLocaleString('en-US', { minimumFractionDigits: d ?? 0, maximumFractionDigits: d ?? 0 })
    if (q.sign && v > 0) s = `+${s}`
    return `${q.prefix || ''}${s}${q.suffix || ''}`
  }
  /** 涨跌色：cn 红涨绿跌（默认，A 股 / 港股习惯）、intl 绿涨红跌（美股 / 币圈）；和 MGKit.finance 同色 */
  const UPDOWN = { cn: { up: '#F23645', down: '#089981' }, intl: { up: '#089981', down: '#F23645' } }
  const toneOf = (v, conv) => {
    const c = UPDOWN[conv] || UPDOWN.cn
    return v > 0 ? c.up : v < 0 ? c.down : '#9AA4B2'
  }

  // ── 手绘线条 / 纸质小物件（贴纸的胶带、图钉，印章、撕边）──────────

  /** 一条折线按长度比例只画前 p（0–1）：圈注、箭头、下划线「画出来」用 */
  function strokePart(ctx, pts, p) {
    if (pts.length < 2 || p <= 0) return null
    let total = 0
    const seg = []
    for (let i = 1; i < pts.length; i += 1) {
      const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
      seg.push(l)
      total += l
    }
    const want = total * clamp01(p)
    ctx.beginPath()
    ctx.moveTo(pts[0][0], pts[0][1])
    let acc = 0
    let tip = pts[0]
    for (let i = 1; i < pts.length; i += 1) {
      const l = seg[i - 1]
      if (acc + l >= want) {
        const f = l > 0 ? (want - acc) / l : 0
        tip = [lerp(pts[i - 1][0], pts[i][0], f), lerp(pts[i - 1][1], pts[i][1], f)]
        ctx.lineTo(tip[0], tip[1])
        break
      }
      ctx.lineTo(pts[i][0], pts[i][1])
      acc += l
      tip = pts[i]
    }
    ctx.stroke()
    return tip
  }

  /**
   * 半透明胶带（MGKit.collage.tape 的画法）：长边直、两头往里咬的锯齿（一齿约 5 像素@1080），
   * 浅米色 78% + 上亮下暗的一层渐变。cx / cy 中心、w × h、转角 rot 度。
   */
  function drawTape(ctx, cx, cy, w, h, rot, seed, salt, color, unit) {
    const k = unit || 1
    const teeth = Math.max(4, Math.round(h / (5 * k)))
    const amp = 4.5 * k
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate((rot * Math.PI) / 180)
    ctx.beginPath()
    ctx.moveTo(-w / 2, -h / 2)
    ctx.lineTo(w / 2, -h / 2)
    for (let i = 1; i <= teeth; i += 1) {
      const y = -h / 2 + (h * i) / teeth
      const d = amp * (0.15 + 0.85 * rnd(seed, salt * 31 + i, 61))
      ctx.lineTo(w / 2 - (i % 2 ? d : 0), y)
    }
    ctx.lineTo(-w / 2, h / 2)
    for (let i = teeth - 1; i >= 0; i -= 1) {
      const y = -h / 2 + (h * i) / teeth
      const d = amp * (0.15 + 0.85 * rnd(seed, salt * 37 + i, 62))
      ctx.lineTo(-w / 2 + (i % 2 ? d : 0), y)
    }
    ctx.closePath()
    ctx.fillStyle = color || 'rgba(246,236,204,0.78)'
    ctx.fill()
    const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2)
    g.addColorStop(0, 'rgba(255,255,255,0.34)')
    g.addColorStop(0.45, 'rgba(255,255,255,0)')
    g.addColorStop(1, 'rgba(0,0,0,0.06)')
    ctx.fillStyle = g
    ctx.fill()
    ctx.restore()
  }

  /** 图钉（MGKit.collage.pin）：圆头 + 高光 + 针 + 地上一点影子；x / y 是钉头中心 */
  function drawPin(ctx, x, y, size, color) {
    const s = size / 40
    ctx.save()
    ctx.translate(x - 20 * s, y - 17 * s)
    ctx.fillStyle = 'rgba(0,0,0,0.28)'
    ctx.beginPath()
    ctx.ellipse(25 * s, 45 * s, 7.5 * s, 2.6 * s, 0, 0, TAU)
    ctx.fill()
    ctx.strokeStyle = '#8b8b8b'
    ctx.lineWidth = 2.4 * s
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(20 * s, 27 * s)
    ctx.lineTo(24 * s, 44 * s)
    ctx.stroke()
    ctx.fillStyle = color || '#e5483f'
    ctx.beginPath()
    ctx.arc(20 * s, 17 * s, 13.5 * s, 0, TAU)
    ctx.fill()
    ctx.strokeStyle = 'rgba(0,0,0,0.22)'
    ctx.lineWidth = 2 * s
    ctx.stroke()
    ctx.fillStyle = 'rgba(255,255,255,0.6)'
    ctx.beginPath()
    ctx.arc(15 * s, 12 * s, 4.2 * s, 0, TAU)
    ctx.fill()
    ctx.restore()
  }

  /**
   * 一条撕开的纸边（竖直方向）：沿 x0 上下走、锯齿往两边错开，返回点列（从上到下）。
   * 撕纸过渡、翻页纸的前后沿用；amp 是锯齿深度（px），step 一齿多高。
   */
  function tornEdge(x0, H, amp, step, seed, salt) {
    const pts = []
    const n = Math.max(4, Math.round(H / step))
    for (let i = 0; i <= n; i += 1) {
      const j = i === 0 || i === n ? 0 : (rnd(seed, salt * 101 + i, 71) - 0.5) * 0.7
      const y = ((i + j) / n) * H
      const d = amp * (rnd(seed, salt * 103 + i, 72) - 0.5) * 2
      pts.push([x0 + d, clamp(y, 0, H)])
    }
    return pts
  }

  /** 折线上按长度比例 p 的那一点和那里的走向（箭头头部、笔尖用） */
  function pathAt(pts, p) {
    if (!pts.length) return { x: 0, y: 0, ang: 0 }
    if (pts.length < 2) return { x: pts[0][0], y: pts[0][1], ang: 0 }
    let total = 0
    const seg = []
    for (let i = 1; i < pts.length; i += 1) {
      const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
      seg.push(l)
      total += l
    }
    const want = total * clamp01(p)
    let acc = 0
    for (let i = 1; i < pts.length; i += 1) {
      const l = seg[i - 1]
      if (acc + l >= want || i === pts.length - 1) {
        const f = l > 0 ? clamp01((want - acc) / l) : 0
        return {
          x: lerp(pts[i - 1][0], pts[i][0], f),
          y: lerp(pts[i - 1][1], pts[i][1], f),
          ang: Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0])
        }
      }
      acc += l
    }
    return { x: pts[0][0], y: pts[0][1], ang: 0 }
  }

  /**
   * 这一镜的底在高度 y（画面比例）那里大概多亮（0–1）；照片底 / 两色交错的底说不准，返回 null。
   * 大字不带粗描边的字型（flat / serif / script / mono）要靠它挑字色：实测复古纸本档的黄字压在米色纸上、
   * 黄卡上的黄字「2008」，几乎看不见 —— 粗描边立体字有深色外描边兜着，别的字型没有。
   */
  function bgToneAt(bg, look, y) {
    const k = bg && bg.kind
    const tint = bg && bg.tint
    const L = (hex) => lumOf(hex)
    // 真实材质照片：按贴图的平均亮度（染色只换颜色、不换明暗）；天空照片中间偏亮
    if (k === 'sky') return TEXTURES.sky.tone
    if (k === 'velvet') return L(tint || '#5e0b10')
    if (k === 'mat') return L(tint || '#1f5229')
    if (k === 'paper' || k === 'grid') return TEXTURES.paper.tone
    if (TEXTURES[k] && k !== 'sky') return TEXTURES[k].tone
    if (k === 'card') return L(tint || look.accent)
    if (k === 'burst') return L(tint || '#1d1c21')
    if (k === 'grid') return L(tint || '#ecebe5')
    if (k === 'chalk') return L(tint || '#2d4a39')
    if (k === 'spot') return L(tint || '#131116')
    if (k === 'split') {
      const at = clamp(Number(bg.at) > 0 ? Number(bg.at) : 0.5, 0.15, 0.85)
      // 斜切的分界线在画面中间穿过 at；字一般摆在中间一列，按中线估就够
      return L(Number(y) < at ? tint || '#f2f0eb' : bg.tint2 || '#151515')
    }
    if (k === 'studio') return L(tint || look.bg)
    // 第七版的程序底：按主色估（条纹 / 格子按底色，点阵 / 字纹是暗场）
    if (k === 'stripes') return L(tint || '#13472f')
    if (k === 'gingham') return L(bg.tint2 || '#f6f1e8') * 0.8
    if (k === 'dots') return L(tint || '#0d0d0f')
    if (k === 'wordwall') return L(tint || '#121212')
    return null
  }
  /** 底在 y 那里大概是什么颜色（纯色类的底才说得准，其余 null）：动态排版的强调色字压在同色的绿影棚上要换色 */
  function bgHexAt(bg, look, y) {
    const k = bg && bg.kind
    const tint = bg && bg.tint
    if (k === 'studio') return tint || look.bg
    if (k === 'card') return tint || look.accent
    if (k === 'split') {
      const at = clamp(Number(bg.at) > 0 ? Number(bg.at) : 0.5, 0.15, 0.85)
      return Number(y) < at ? tint || '#f2f0eb' : bg.tint2 || '#151515'
    }
    if (k === 'chalk') return tint || '#2d4a39'
    if (k === 'spot') return tint || '#131116'
    return null
  }
  /** 两种颜色差多远（RGB 距离，0–441） */
  const hexDist = (a, b) => {
    const x = hex2rgb(a)
    const y = hex2rgb(b)
    return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2])
  }

  /** 候选色里挑一个在这块底上读得出的（亮度差够大就用排在前面的，都不够就挑差得最多的） */
  function readableOn(tone, prefs) {
    let best = prefs[0]
    let gap = -1
    for (const c of prefs) {
      const d = Math.abs(lumOf(c) - tone)
      if (d >= 0.42) return c
      if (d > gap) {
        gap = d
        best = c
      }
    }
    return best
  }

  /** 亮度 0–1；一块底色上该压深字还是浅字 */
  const lumOf = (hex) => {
    const c = hex2rgb(hex)
    return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255
  }
  const inkOn = (hex) => (lumOf(hex) > 0.55 ? '#1a1a1a' : '#f5f5f5')
  const strOf = (v) => (typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : '')
  const isCjk = (ch) => /[\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(ch)
  /** 估一段字多宽（字号的倍数）：全角 1、半角 0.6 —— 取景 / 卡片大小用，不求准 */
  const emOf = (s) => {
    let n = 0
    for (const ch of String(s || '')) n += isCjk(ch) ? 1 : 0.6
    return n
  }

  // ── 量字：取景、排版检查、标签卡宽度用真宽 ────────────────────────

  /**
   * 量字的画布。挂载时用真画布；工具层（make_reel_scene 落地前的排版检查）也传一个真画布进来；
   * 离线自检不传，就退回估算（全角 1、半角 0.68 个字号）。
   * 以前取景外框全是估的：「股价不足 2 美元」估出来比画出来窄一截，镜头以为装得下，推完右边那截就出了画。
   */
  let measureCtx = null
  function setMeasure(ctx) {
    measureCtx = ctx && typeof ctx.measureText === 'function' ? ctx : null
  }
  /** 一行字按某个字体量多宽（字号的倍数）：统一在 100px 下量再折算，字号不同不用重量 */
  function emWidth(line, family, weight) {
    const s = String(line || '')
    if (!s) return 0
    if (measureCtx) {
      measureCtx.font = `${weight || '900'} 100px ${family || BLOCK_FAMILY}`
      const w = measureCtx.measureText(s).width
      if (Number.isFinite(w) && w > 0) return w / 100
    }
    let n = 0
    for (const ch of s) n += isCjk(ch) ? 1 : /\s/.test(ch) ? 0.3 : 0.68
    return n
  }
  const LABEL_FAMILY = '"Arial Black","Microsoft YaHei",sans-serif'
  const BAND_FAMILY = '"Microsoft YaHei","Segoe UI",sans-serif'
  const SIGN_FAMILY = '"Segoe Script","Brush Script MT","Microsoft YaHei",cursive'

  /**
   * 标签卡多宽（px）：写了 w 按 w；没写按字的真宽 + 两边留白。
   * 以前一律 0.62 个画面宽：四个字也是一大块，竖屏里一张卡就占了大半个画面、压到旁边的人像上。
   */
  function labelW(it, W, H) {
    if (Number(it.w) > 0) return W * Number(it.w)
    const lines = plainLines(it.text)
    const size = H * (Number(it.size) > 0 ? Number(it.size) : 0.05)
    const widest = lines.reduce((m, l) => Math.max(m, emWidth(l, LABEL_FAMILY, '900')), 0) * size
    // 字装在卡片宽的 88% 里（draw 的 fitText 口径），两边再各留 0.35 个字号
    return clamp(widest / 0.88 + size * 0.7, W * 0.18, W * 0.86)
  }
  /** 底衬条多长（px）：写了 w 按 w；没写按条上的字的真宽（条上的字是条高的 0.6） */
  function bandW(it, W, H) {
    if (Number(it.w) > 0) return W * Number(it.w)
    const h = H * (Number(it.size) > 0 ? Number(it.size) : 0.055)
    const text = plainLines(String(it.text || '').replace(/\|/g, ' ')).join(' ')
    const w = emWidth(text, BAND_FAMILY, '800') * h * 0.6
    return clamp(w / 0.9 + h * 0.5, W * 0.16, W * 0.92)
  }

  /**
   * 一段字的断行候选：| 已经分好的行照旧，一行里能断的位置（不在 ==…== / ~~…~~ 里面；中文按词，英文按空格）。
   * 返回 [{ raw: 这一行的原文（带标记）, cuts: [可以在第几个原文字符前断] }]。
   */
  function breakSpots(rawLine) {
    const arr = [...rawLine]
    const spots = []
    let open = null
    const marked = new Array(arr.length + 1).fill(false)
    for (let i = 0; i < arr.length; i += 1) {
      const two = arr[i] + (arr[i + 1] || '')
      if (two === '==' || two === '~~') {
        open = open === two ? null : open || two
        marked[i] = true
        marked[i + 1] = true
        i += 1
        continue
      }
      marked[i] = Boolean(open)
    }
    // 词边界：有 Intl.Segmenter 按词（「大模型 / 为什么」），没有就每个中文字之间都能断
    const words = new Set()
    const plain = arr.join('')
    if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
      try {
        let at = 0
        for (const seg of new Intl.Segmenter('zh', { granularity: 'word' }).segment(plain)) {
          at += [...seg.segment].length
          words.add(at)
        }
      } catch (err) {
        // 忽略：退回按字断
      }
    }
    const NO_HEAD = /^[，。、！？：；”’）》,.!?;:)%]$/
    for (let i = 1; i < arr.length; i += 1) {
      if (marked[i] || marked[i - 1]) continue
      if (NO_HEAD.test(arr[i])) continue
      const a = arr[i - 1]
      const b = arr[i]
      if (/\s/.test(b) || /\s/.test(a)) spots.push(i)
      else if (isCjk(a) || isCjk(b)) {
        // 中文：有词边界信息就只在词边界断，没有就哪都能断；数字 / 英文单词中间不断
        if (/[A-Za-z0-9]/.test(a) && /[A-Za-z0-9]/.test(b)) continue
        if (!words.size || words.has(i)) spots.push(i)
      }
    }
    return spots
  }

  /**
   * 放不下就换行 / 缩字（make_reel_scene 排版用，引擎画的时候只会缩、不会折）：
   * it 是一个字类元件，maxW 是它能占的宽（px）。先按原样量；宽了先试着折成两行（大字最多三行），
   * 挑最匀的断法（不在荧光笔里断、行首不放标点）；还宽就等比缩字，缩到最小字号还放不下就报 fits:false。
   * 返回 { text, size（画面高的比例）, lines, width（px）, fits, wrapped, shrunk }。
   */
  function fitTextItem(it, W, H, maxW, opts) {
    const o = opts || {}
    const kind = it.kind
    const raw = String(it.text || '')
    const short = Math.min(W, H)
    const defSize = kind === 'title' ? 0.085 : kind === 'label' ? 0.05 : kind === 'band' ? 0.055 : kind === 'sign' ? 0.045 : 0.06
    const size0 = H * (Number(it.size) > 0 ? Number(it.size) : defSize)
    // 最小字号（px）：大字不小于短边的 4.2%、标签 / 衬条不小于 3.2%（caption-rules：辅助字 ≥ 短边 3%）
    const minPx = short * (Number(o.minShort) > 0 ? Number(o.minShort) : kind === 'title' ? 0.042 : 0.032)
    const face = TITLE_FACES[it.face] || TITLE_FACES.block
    const fam = kind === 'title' ? face.family : kind === 'band' ? BAND_FAMILY : kind === 'sign' ? SIGN_FAMILY : LABEL_FAMILY
    const weight = kind === 'title' ? face.weight || '900' : kind === 'band' ? '800' : kind === 'sign' ? 'italic 600' : '900'
    const m = kind === 'title' ? titleMetrics(it, plainLines(raw).join('')) : null
    // 每行的宽（px）按字号 px：大字带描边 / 厚度 / 实心块那一圈；标签卡的字装在卡宽的 88% 里、两边各 0.35 字号；衬条的字是条高的 0.6
    const widthAt = (rows, px) => {
      const em = rows.reduce((mx, l) => Math.max(mx, emWidth(l, fam, weight)), 0)
      if (kind === 'title') return (em + m.outer + m.depth + m.pad * 2) * px
      if (kind === 'label') return (em * px) / 0.88 + px * 0.7
      if (kind === 'band') return (em * px * 0.6) / 0.9 + px * 0.5
      return em * px
    }
    const rowsOf = (text) => plainLines(text)
    const canWrap = (kind === 'title' || kind === 'label') && o.wrap !== false
    const maxLines = kind === 'title' ? 3 : 2
    const best = { text: raw, rows: rowsOf(raw), px: size0 }
    let w0 = widthAt(best.rows, size0)
    if (w0 <= maxW + 0.5) return { text: raw, size: size0 / H, lines: best.rows.length, width: w0, fits: true, wrapped: false, shrunk: false }
    let wrapped = false
    if (canWrap) {
      // 每一行各自试着断成两段（已经是多行的不再加行，超过上限就不断）
      const rawLines = raw.split('|')
      let cur = rawLines.slice()
      for (let round = 0; round < maxLines - 1 && cur.length < maxLines; round += 1) {
        // 挑最宽的那一行来断
        let wi = 0
        let ww = -1
        cur.forEach((l, i) => {
          const w = widthAt(rowsOf(l), size0)
          if (w > ww) {
            ww = w
            wi = i
          }
        })
        const line = cur[wi]
        const arr = [...line]
        const spots = breakSpots(line)
        if (!spots.length) break
        let pick = null
        for (const at of spots) {
          const a = arr.slice(0, at).join('').trim()
          const b = arr.slice(at).join('').trim()
          if (!a || !b) continue
          // 收尾不留孤字：两段都至少两个字
          if ([...plainLines(a).join('')].length < 2 || [...plainLines(b).join('')].length < 2) continue
          const next = cur.slice(0, wi).concat([a, b], cur.slice(wi + 1))
          const w = widthAt(rowsOf(next.join('|')), size0)
          const bal = Math.abs(emWidth(plainLines(a).join(''), fam, weight) - emWidth(plainLines(b).join(''), fam, weight))
          if (!pick || w < pick.w - 0.5 || (Math.abs(w - pick.w) <= 0.5 && bal < pick.bal)) pick = { next, w, bal }
        }
        if (!pick) break
        cur = pick.next
        wrapped = true
        if (pick.w <= maxW + 0.5) break
      }
      if (wrapped) {
        best.text = cur.join('|')
        best.rows = rowsOf(best.text)
        w0 = widthAt(best.rows, size0)
      }
    }
    if (w0 <= maxW + 0.5) return { text: best.text, size: size0 / H, lines: best.rows.length, width: w0, fits: true, wrapped, shrunk: false }
    const px = Math.max(minPx, size0 * (maxW / w0))
    const w1 = widthAt(best.rows, px)
    return { text: best.text, size: px / H, lines: best.rows.length, width: w1, fits: w1 <= maxW + 0.5, wrapped, shrunk: px < size0 - 0.01 }
  }

  /**
   * 带行内标记的一段字按宽度折行（新闻卡的标题 / 正文）：中文按字断、英文尽量在空格处断，| 强制换行。
   * measure(字) → 宽（px）。返回 [[字, 'hl' | 'strike' | null], …] 的行；超过 maxLines 行的截掉、最后一行末尾换成 …
   */
  function wrapMarked(text, maxW, measure, maxLines) {
    const out = []
    for (const para of markLines(text)) {
      const paraStart = out.length
      const cells = [...para.text].map((ch, i) => {
        const m = para.marks.find((k) => i >= k.from && i < k.to)
        return [ch, m ? m.kind : null]
      })
      let line = []
      let w = 0
      let lastSpace = -1
      for (const cell of cells) {
        const cw = measure(cell[0])
        // 行首不放句读（「，」「。」挂在上一行末尾，超出一点点没关系）—— 实测第三行开头是一个逗号
        const hang = /^[，。、！？：；”’）》,.!?;:)]$/.test(cell[0])
        if (line.length && w + cw > maxW && !hang) {
          // 英文单词别从中间断：退回到这一行最后一个空格
          if (lastSpace > 0 && /[A-Za-z0-9]/.test(cell[0]) && !isCjk(cell[0])) {
            out.push(line.slice(0, lastSpace))
            line = line.slice(lastSpace + 1)
          } else {
            out.push(line)
            line = []
          }
          while (line.length && /\s/.test(line[0][0])) line.shift()
          w = line.reduce((s, c) => s + measure(c[0]), 0)
          lastSpace = -1
          line.forEach((c, i) => {
            if (/\s/.test(c[0])) lastSpace = i
          })
        }
        if (line.length === 0 && /\s/.test(cell[0])) continue
        line.push(cell)
        w += cw
        if (/\s/.test(cell[0])) lastSpace = line.length - 1
      }
      if (line.length) out.push(line)
      // 一段里收尾不留孤字（只看这一段折出来的那几行；行数组是同一个，挪字直接改到 out 里）
      balanceLast(out.slice(paraStart))
    }
    if (maxLines > 0 && out.length > maxLines) {
      const cut = out.slice(0, maxLines)
      const last = cut[maxLines - 1]
      while (last.length > 1 && last.reduce((s, c) => s + measure(c[0]), 0) + measure('…') > maxW) last.pop()
      last.push(['…', null])
      return cut
    }
    return out
  }

  // ── 新元件的排版口径（镜头取景 itemBox 和 draw 共用一套）─────────

  /** 数字滚动的单位：中文大数（≥ 1 万默认开）按最终值定一个单位，滚动过程中单位不跳 */
  function counterUnit(it) {
    const v = Number(it.value) || 0
    const zh = it.zh === undefined ? Math.abs(v) >= 1e4 : !!it.zh
    const a = Math.abs(v)
    if (!zh || a < 1e4) return { div: 1, unit: '' }
    if (a >= 1e12) return { div: 1e12, unit: '万亿' }
    if (a >= 1e8) return { div: 1e8, unit: '亿' }
    return { div: 1e4, unit: '万' }
  }
  /**
   * 数字滚动这一刻显示的字（v 不给 = 最终值）。小数位按最终值定（1.28 万亿 → 两位、1.5 亿 → 一位），
   * 滚动过程中位数不变 —— 字宽不跳、字号按最终那串定一次。
   */
  function counterText(it, v) {
    const u = counterUnit(it)
    const final = Number(it.value) || 0
    const fx = Math.abs(final / u.div)
    const auto =
      Math.abs(Math.round(fx * 100) - Math.round(fx * 10) * 10) > 0 ? 2 : Math.abs(Math.round(fx * 10) - Math.round(fx) * 10) > 0 ? 1 : 0
    const d = Number.isFinite(Number(it.decimals)) && it.decimals !== '' && it.decimals !== null ? clamp(Math.round(Number(it.decimals)), 0, 4) : auto
    const x = (v === undefined ? final : v) / u.div
    const body =
      u.div > 1 ? Math.abs(x).toFixed(d) : Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })
    const sign = x < 0 && Math.abs(x) >= 0.5 * 10 ** -d ? '-' : it.sign && x > 0 ? '+' : ''
    return `${strOf(it.prefix)}${sign}${body}${u.unit}${strOf(it.suffix)}`
  }
  /** 涨跌徽章的字：▲ +3.20% / ▼ -1.10%（给了 text 就用 text） */
  function badgeText(it) {
    const t = strOf(it.text)
    if (t) return t
    const v = Number(it.value) || 0
    const d = Number.isFinite(Number(it.decimals)) && it.decimals !== undefined ? clamp(Math.round(Number(it.decimals)), 0, 4) : 2
    const arrow = v > 0 ? '▲' : v < 0 ? '▼' : '■'
    const suffix = it.suffix === undefined ? '%' : strOf(it.suffix)
    return `${arrow} ${v > 0 ? '+' : v < 0 ? '-' : ''}${Math.abs(v).toFixed(d)}${suffix}`
  }
  /** 图表数据：[3, 5, 8] / [{ label, value, color }] / { 标签: 值 } 都认 */
  function chartData(it) {
    const raw = it.data
    let list = []
    if (Array.isArray(raw)) {
      list = raw.map((d, i) =>
        d && typeof d === 'object'
          ? { label: strOf(d.label !== undefined ? d.label : d.name), value: Number(d.value), color: strOf(d.color) }
          : { label: Array.isArray(it.labels) ? strOf(it.labels[i]) : '', value: Number(d), color: '' }
      )
    } else if (raw && typeof raw === 'object') {
      list = Object.keys(raw).map((k) => ({ label: k, value: Number(raw[k]), color: '' }))
    }
    return list.filter((d) => Number.isFinite(d.value)).slice(0, 24)
  }
  const CHART_KINDS = new Set(['bars', 'line', 'compare'])
  /** 图表卡（柱状 / 折线 / 对比条）的外框：中心 + 宽高（px） */
  function chartBox(it, W, H) {
    const at = (v, def) => (v === undefined || v === null || !Number.isFinite(Number(v)) ? def : Number(v))
    const w = W * clamp(at(it.w, 0.84), 0.2, 1.4)
    let h
    if (it.kind === 'compare') {
      const rows = Math.max(1, chartData(it).length)
      h = H * at(it.h, rows * 0.062 + (strOf(it.title) ? 0.055 : 0) + 0.04)
    } else h = H * at(it.h, 0.3)
    return { x: W * at(it.x, 0.5), y: H * at(it.y, 0.45), w, h: Math.max(H * 0.05, h) }
  }
  /** 成组小图标的排法：n 个、几列、每个多大、每个格子的中心（相对中心点，px） */
  function iconsLayout(it, W, H) {
    const names = Array.isArray(it.names) ? it.names.map(strOf).filter(Boolean) : []
    const n = clamp(names.length || Math.round(Number(it.count) || 5), 1, 40)
    const cols = clamp(Math.round(Number(it.cols) || (n <= 6 ? n : Math.ceil(n / Math.ceil(n / 6)))), 1, 10)
    const rows = Math.ceil(n / cols)
    const want = H * (Number(it.size) > 0 ? Number(it.size) : 0.055)
    const size = Math.min(want, (W * 0.86) / (cols * 1.35))
    const gap = size * 1.35
    const labels = Array.isArray(it.labels) ? it.labels.map(strOf) : []
    const lab = labels.some(Boolean) ? size * 0.42 : 0
    const cells = []
    for (let i = 0; i < n; i += 1) {
      const r = Math.floor(i / cols)
      const c = i % cols
      const inRow = Math.min(cols, n - r * cols)
      cells.push({ x: (c - (inRow - 1) / 2) * gap, y: (r - (rows - 1) / 2) * (gap + lab), name: names[i] || strOf(it.icon) || 'user', label: labels[i] || '' })
    }
    return { n, cols, rows, size, gap, lab, cells, w: cols * gap, h: rows * (gap + lab) }
  }

  const DOC_SERIF = '"Times New Roman","Songti SC","SimSun",serif'
  const DOC_SANS = '"Microsoft YaHei","PingFang SC","Segoe UI",sans-serif'
  /**
   * 新闻 / 文档卡的排版（px，卡片中心为原点）：刊头 → 细线 + 日期 → 标题 → 截图 → 正文。
   * measure(字, font) → 宽。plan 里取景用估的（全角 1、半角 0.6 个字号），draw 里用 measureText ——
   * 两边折行可能差一两个字，卡片大小差一点不要紧（镜头取景本来就是估的）。
   * hl：第一处荧光笔（正文 / 标题里的 ==…==，或截图上的 region）在卡片里的位置，镜头最后推过去看它。
   */
  function docLayout(it, W, H, measure, aspect) {
    const est = (s, font) => {
      const m = /(\d+(?:\.\d+)?)px/.exec(font)
      return emOf(s) * (m ? Number(m[1]) : 16)
    }
    const ms = measure || est
    const w = W * (Number(it.w) > 0 ? clamp(Number(it.w), 0.3, 1.3) : 0.82)
    const pad = w * 0.07
    const inner = w - pad * 2
    const rows = []
    let y = pad
    const mast = strOf(it.masthead)
    const date = strOf(it.date)
    if (mast) {
      const size = w * 0.075
      rows.push({ kind: 'mast', y: y + size * 0.5, size, text: mast })
      y += size * 1.1
    }
    if (mast || date) {
      rows.push({ kind: 'rule', y: y + w * 0.008 })
      y += w * 0.024
      if (date) {
        const size = w * 0.03
        rows.push({ kind: 'date', y: y + size * 0.6, size, text: date })
        y += size * 1.6
      }
      y += w * 0.012
    }
    const pushText = (text, kind, size, weight, maxLines, lead) => {
      const font = `${weight} ${size.toFixed(1)}px ${DOC_SANS}`
      const lines = wrapMarked(text, inner, (ch) => ms(ch, font), maxLines)
      for (const cells of lines) {
        rows.push({ kind, y: y + size * lead * 0.5, size, font, cells })
        y += size * lead
      }
    }
    // 字号按手机上读得清给（实测 0.066 / 0.042 在竖屏里偏小）
    if (strOf(it.title)) {
      pushText(String(it.title), 'title', w * 0.074, 900, 3, 1.3)
      y += w * 0.018
    }
    const hasImg = !!strOf(it.asset)
    if (hasImg) {
      const ar = Number(aspect) > 0 ? Number(aspect) : 0.62
      const ih = Math.min(inner * ar, w * 1.15)
      rows.push({ kind: 'img', y: y + ih / 2, h: ih, w: inner })
      y += ih + w * 0.03
    }
    if (strOf(it.body)) pushText(String(it.body), 'body', w * 0.05, 400, hasImg ? 3 : 7, 1.6)
    const h = Math.max(w * 0.3, y + pad * 0.7)
    // 坐标换成以卡片中心为原点
    for (const r of rows) r.y -= h / 2
    let hl = null
    for (const r of rows) {
      if (hl) break
      if (r.kind === 'img' && it.region && typeof it.region === 'object') {
        const g = it.region
        const rx = clamp(Number(g.x) || 0, 0, 1)
        const ry = clamp(Number(g.y) || 0, 0, 1)
        const rw = clamp(Number(g.w) || 0.5, 0.02, 1)
        const rh = clamp(Number(g.h) || 0.12, 0.02, 1)
        hl = { x: -inner / 2 + (rx + rw / 2) * inner, y: r.y - r.h / 2 + (ry + rh / 2) * r.h, w: rw * inner, h: rh * r.h }
      }
      if (r.cells) {
        let x = -inner / 2
        let x0 = null
        let x1 = null
        for (const [ch, k] of r.cells) {
          const cw = ms(ch, r.font)
          if (k === 'hl') {
            if (x0 === null) x0 = x
            x1 = x + cw
          }
          x += cw
        }
        if (x0 !== null) hl = { x: (x0 + x1) / 2, y: r.y, w: x1 - x0, h: r.size * 1.2 }
      }
    }
    return { w, h, pad, inner, rows, hl }
  }

  /**
   * 收尾不留孤字：最后一行只剩一两个字（「…结算部分石 / 油」）就从上一行挪几个下来，最后一行至少三个字。
   * 英文的行不动（挪了会把单词拆开）。原地改。
   */
  function balanceLast(lines) {
    if (lines.length < 2) return lines
    const last = lines[lines.length - 1]
    const prev = lines[lines.length - 2]
    const cjk = (cells) => cells.every((c) => isCjk(c[0]) || /[\s，。、！？：；”’）》]/.test(c[0]))
    if (last.length >= 3 || !cjk(last) || !cjk(prev)) return lines
    while (last.length < 3 && prev.length > 4) last.unshift(prev.pop())
    return lines
  }

  /** 手绘圈注的外框（px，层坐标）：圈住的元件在 plan 里量好的（__box），不然按 x / y / w / h */
  function markGeom(it, W, H) {
    if (it.__box) return it.__box
    const at = (v, def) => (v === undefined || v === null || !Number.isFinite(Number(v)) ? def : Number(v))
    return { x: W * at(it.x, 0.5), y: H * at(it.y, 0.5), w: W * at(it.w, 0.4), h: H * at(it.h, 0.08) }
  }
  /** 箭头的曲线（px，层坐标）：起点 → 终点，bend 往一侧弯（-1–1，默认 0.25），28 个点 */
  function arrowCurve(it, W, H) {
    const pt = (v, dx, dy) =>
      Array.isArray(v) ? [Number(v[0]), Number(v[1])] : v && typeof v === 'object' ? [W * (Number(v.x) || 0), H * (Number(v.y) || 0)] : [W * dx, H * dy]
    const a = it.__from || pt(it.from, 0.3, 0.6)
    const b = it.__to || pt(it.to, 0.7, 0.4)
    const bend = it.bend === undefined ? 0.25 : clamp(Number(it.bend) || 0, -1, 1)
    const mx = (a[0] + b[0]) / 2
    const my = (a[1] + b[1]) / 2
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const nx = -(b[1] - a[1]) / len
    const ny = (b[0] - a[0]) / len
    const c = [mx + nx * bend * len * 0.5, my + ny * bend * len * 0.5]
    const pts = []
    for (let i = 0; i <= 28; i += 1) {
      const u = i / 28
      pts.push([(1 - u) ** 2 * a[0] + 2 * (1 - u) * u * c[0] + u * u * b[0], (1 - u) ** 2 * a[1] + 2 * (1 - u) * u * c[1] + u * u * b[1]])
    }
    return pts
  }
  /** 地图卡的外框（px） */
  function mapBox(it, W, H) {
    const at = (v, def) => (v === undefined || v === null || !Number.isFinite(Number(v)) ? def : Number(v))
    const w = W * clamp(at(it.w, 0.86), 0.3, 1.4)
    const h = it.h !== undefined ? H * clamp(at(it.h, 0.4), 0.1, 1.2) : w * 0.78
    return { x: W * at(it.x, 0.5), y: H * at(it.y, 0.42), w, h }
  }

  // ── 出场 / 待机小动作 ───────────────────────────────────────────

  /**
   * 出场（元件在 outAt 秒开始离开，outSec 秒走完）。参考片里切点前的那一镜不做出场 ——
   * 出场是给**镜内换图**用的：一张飞走、下一张进来，不用每次都硬切。
   */
  const EXITS = {
    fly: { name: '飞走', sec: 0.3 },
    shrink: { name: '缩没', sec: 0.28 },
    fade: { name: '淡出', sec: 0.3 },
    peel: { name: '撕走', sec: 0.45 },
    drop: { name: '掉下去', sec: 0.4 },
    /**
     * 第六版：虚化退后 —— 动态排版换句的标配（「happiness will come」虚掉退到后面，「but this point will never arrive」在前面对焦）。
     * 走完**不消失**（stay）：虚着、小一点、淡一点留在画面里给下一句垫底。
     */
    recede: { name: '虚化退后', sec: 0.45, stay: true }
  }
  const EXIT_KEYS = Object.keys(EXITS)
  /** 出场：q 0–1 → { a 不透明度, s 缩放, dx / dy（画面比例）, rot 度, blur（短边比例，recede 才有） }。出场比入场快、ease-in（越走越快） */
  function exitOf(kind, q, it, seed, salt) {
    if (kind === 'recede') {
      // 退后不是「走掉」：ease-out 先快后慢地虚下去，停在 0.32 的透明度
      const r = E.out(q)
      return { a: 1 - 0.68 * r, s: 1 - 0.08 * r, dx: 0, dy: 0, rot: 0, blur: 0.011 * r }
    }
    const k = E.in(q)
    if (kind === 'shrink') return { a: 1 - clamp01((q - 0.7) / 0.3), s: Math.max(0.001, 1 - k), dx: 0, dy: 0, rot: 10 * k }
    if (kind === 'fade') return { a: 1 - q, s: 1 - 0.04 * q, dx: 0, dy: 0, rot: 0 }
    if (kind === 'drop') return { a: 1, s: 1, dx: 0, dy: 1.15 * k, rot: 12 * k }
    if (kind === 'peel') {
      // MGKit.collage.peel：往一侧歪着撕起来、往上飘走、淡掉
      const side = rnd(seed, salt, 81) > 0.5 ? 1 : -1
      return { a: 1 - k, s: 1 - 0.06 * k, dx: side * 0.11 * k, dy: -0.12 * k, rot: side * (8 + 6 * rnd(seed, salt, 82)) * k }
    }
    // fly：往 to 那边甩出去（默认左）
    const to = it && (it.to === 'right' || it.to === 'top' || it.to === 'bottom') ? it.to : 'left'
    const dist = 1.25 * k
    return {
      a: 1,
      s: 1 - 0.1 * k,
      dx: to === 'left' ? -dist : to === 'right' ? dist : 0,
      dy: to === 'top' ? -dist : to === 'bottom' ? dist : 0,
      rot: (to === 'left' || to === 'top' ? -14 : 14) * k
    }
  }

  /**
   * 待机小动作（进场之后一直在）：breathe 呼吸缩放、float 上下漂、sway 吊着左右摆。
   * 幅度很小 —— 是「这东西是活的」，不是动画主角。spin（慢转）、grow（持续放大）还是原来那两个。
   */
  const IDLES = { breathe: { name: '呼吸' }, float: { name: '漂浮' }, sway: { name: '摇摆' }, none: { name: '不动' } }
  function idleOf(kind, t, it, seed, salt) {
    const amp = Number(it.idleAmp) > 0 ? Number(it.idleAmp) : 1
    const ph = TAU * rnd(seed, salt, 91)
    if (kind === 'breathe') return { s: 1 + 0.018 * amp * Math.sin((TAU * t) / 2.4 + ph), dy: 0, rot: 0 }
    if (kind === 'float') return { s: 1, dy: 0.007 * amp * Math.sin((TAU * t) / 3.2 + ph), rot: 0.6 * amp * Math.sin((TAU * t) / 4.1 + ph) }
    if (kind === 'sway') return { s: 1, dy: 0, rot: 2.6 * amp * Math.sin((TAU * t) / 2.2 + ph), pivotTop: true }
    return null
  }

  // ── 统一调色（像素处理，图加载好之后每张做一次）────────────────

  /**
   * 网上找的图色调五花八门，按配色档统一一下，杂图看起来才像同一套美术：
   * - unify：降一点饱和、提一点对比、往纸色偏 7%、加细颗粒（最轻，真实照片底默认这个）；
   * - mono：黑白 + 对比（纪录黑白档默认）；duotone：按亮度映射到「暗部色 → 亮部色」两色；
   * - halftone：黑白网点（45° 网格，网点面积 ∝ 暗度）；print：报纸印刷（低饱和、偏纸色、压一点层次、颗粒）。
   * **人脸照片别加 mono / duotone / halftone**（MGKit.collage 同一条规矩）：元件上传 treat:"none"。
   * 纯函数：原地改 RGBA，透明度不动。
   */
  const TREATS = {
    none: { name: '原样' },
    unify: { name: '统一色调' },
    mono: { name: '黑白' },
    duotone: { name: '双色调' },
    halftone: { name: '半调网点' },
    print: { name: '报纸印刷' },
    // 第六版：抠像压成一块纯色剪影（动态排版里的白色 / 黑色人群、握手剪影）；颜色按元件的 tone（white / ink / accent / #hex），默认墨色
    silhouette: { name: '纯色剪影' },
    // 第七版：黑白照片里只留一种颜色（法拉利那条只有车是红的）；留哪种按元件的 keepColor（默认配色档的强调色），keepTol 色相容差
    keep: { name: '只留一种颜色' }
  }
  const TREAT_KEYS = Object.keys(TREATS)
  /** 剪影的调色键带上颜色（同一张图做白剪影、黑剪影是两张）：「silhouette:#rrggbb」 */
  const silhouetteKey = (hex) => `silhouette:${String(hex || '#141414').toLowerCase()}`
  /** 只留一种颜色的调色键：「keep:#rrggbb:容差」（容差是色相差，0–0.5，默认 0.09 ≈ 前后 32°） */
  const keepKey = (hex, tol) => `keep:${String(hex || '#d62828').toLowerCase()}:${clamp(Number(tol) > 0 ? Number(tol) : 0.09, 0.02, 0.5).toFixed(3)}`
  /**
   * 抠像键（第七版，素材自己带底时用：绿幕素材、黑底的火 / 烟 / 粒子、白底的线稿）。和时间线的 fx-chroma / fx-luma 同一套数学：
   * key:"#00ff00" 色度（按 CbCr 距离，tol 容差、soft 软边、溢色压回去）；key:"black" 黑底变透明（越暗越透明）；key:"white" 白底变透明。
   * 写成调色键串在 treat 前面：「key:#00ff00:0.16:0.1+mono」—— 一张图做一次，视频每帧做（见 mount 的 kit.live）。
   */
  function keyKeyOf(spec) {
    if (spec === undefined || spec === null || spec === false || spec === '' || spec === 'none') return ''
    const o = typeof spec === 'object' ? spec : { color: spec }
    const raw = String(o.color === undefined ? 'green' : o.color).trim().toLowerCase()
    const color = raw === 'green' ? '#00ff00' : raw === 'blue' ? '#0047ff' : raw
    if (color !== 'black' && color !== 'white' && !/^#[0-9a-f]{6}$/.test(color)) return ''
    const tol = clamp(Number(o.tol) > 0 ? Number(o.tol) : color === 'black' || color === 'white' ? 0.08 : 0.16, 0.01, 0.9)
    const soft = clamp(Number(o.soft) > 0 ? Number(o.soft) : 0.12, 0.01, 0.9)
    return `key:${color}:${tol.toFixed(3)}:${soft.toFixed(3)}`
  }
  function keyPixels(d, n, mode) {
    const [, color, tolS, softS] = String(mode).split(':')
    const tol = Number(tolS) || 0.16
    const soft = Number(softS) || 0.12
    if (color === 'black' || color === 'white') {
      // 亮度键：最亮的通道当亮度（黑底上的橙色火苗不会因为 luma 低被抠掉）
      for (let i = 0; i < n * 4; i += 4) {
        const v = Math.max(d[i], d[i + 1], d[i + 2]) / 255
        const x = color === 'black' ? v : 1 - Math.min(d[i], d[i + 1], d[i + 2]) / 255
        const a = clamp01((x - tol) / soft)
        d[i + 3] = Math.round(d[i + 3] * a)
      }
      return
    }
    const k = hex2rgb(color)
    const cb = (r, g, b) => -0.169 * r - 0.331 * g + 0.5 * b
    const cr = (r, g, b) => 0.5 * r - 0.419 * g - 0.081 * b
    const kb = cb(k[0], k[1], k[2])
    const kr = cr(k[0], k[1], k[2])
    const kn = Math.hypot(kb, kr) || 1
    const greenish = k[1] >= k[0] && k[1] >= k[2]
    for (let i = 0; i < n * 4; i += 4) {
      const r = d[i]
      const g = d[i + 1]
      const b = d[i + 2]
      const dist = Math.hypot(cb(r, g, b) - kb, cr(r, g, b) - kr) / kn
      const a = clamp01((dist - tol) / soft)
      d[i + 3] = Math.round(d[i + 3] * a)
      // 溢色：边上残留的绿 / 蓝压回另外两个通道的最大值（fx-chroma 的 spill 同一个做法）
      if (a > 0 && a < 1) {
        if (greenish) d[i + 1] = Math.min(g, Math.max(r, b))
        else d[i + 2] = Math.min(b, Math.max(r, g))
      }
    }
  }
  /** 只留一种颜色：和 keep 色相差在容差内、又有饱和度的像素保留，其余压成黑白（带一点对比） */
  function keepPixels(d, n, mode) {
    const [, color, tolS] = String(mode).split(':')
    const tol = Number(tolS) || 0.09
    const hue = (r, g, b) => {
      const mx = Math.max(r, g, b)
      const mn = Math.min(r, g, b)
      const c = mx - mn
      if (c < 1e-6) return { h: 0, s: 0 }
      let h = mx === r ? ((g - b) / c) % 6 : mx === g ? (b - r) / c + 2 : (r - g) / c + 4
      h /= 6
      if (h < 0) h += 1
      return { h, s: c / Math.max(1, mx) }
    }
    const k = hex2rgb(color)
    const kh = hue(k[0], k[1], k[2]).h
    for (let i = 0; i < n * 4; i += 4) {
      const r = d[i]
      const g = d[i + 1]
      const b = d[i + 2]
      const { h, s } = hue(r, g, b)
      let dh = Math.abs(h - kh)
      if (dh > 0.5) dh = 1 - dh
      const keep = clamp01((tol - dh) / (tol * 0.5)) * clamp01((s - 0.18) / 0.22)
      const y = clamp(128 + (0.299 * r + 0.587 * g + 0.114 * b - 128) * 1.1, 0, 255)
      d[i] = lerp(y, r, keep)
      d[i + 1] = lerp(y, g, keep)
      d[i + 2] = lerp(y, b, keep)
    }
  }
  function gradePixels(d, w, h, mode, look, seed) {
    if (!mode || mode === 'none') return
    // 第七版：几步串起来（抠绿幕 + 黑白、抠黑底 + 只留红色……）：「key:#00ff00:0.16:0.12+mono」
    if (String(mode).includes('+')) {
      for (const m of String(mode).split('+')) gradePixels(d, w, h, m, look, seed)
      return
    }
    if (String(mode).startsWith('key:')) {
      keyPixels(d, w * h, mode)
      return
    }
    if (String(mode).startsWith('keep:')) {
      keepPixels(d, w * h, mode)
      return
    }
    if (String(mode).startsWith('silhouette')) {
      const c = hex2rgb(String(mode).split(':')[1] || look.ink || '#141414')
      // 只换颜色、透明度不动：抠像的软边照样是软的
      for (let i = 0; i < w * h * 4; i += 4) {
        d[i] = c[0]
        d[i + 1] = c[1]
        d[i + 2] = c[2]
      }
      return
    }
    const paper = hex2rgb(look.paper)
    const dark = hex2rgb(look.duoDark || look.titleOuter || '#161513')
    const light = hex2rgb(look.duoLight || look.paper)
    const N = w * h
    // 颗粒用整数哈希（每个像素一个固定值，换帧不变）
    const noise = (i) => {
      let x = (i * 374761393 + (seed | 0) * 668265263) | 0
      x = (x ^ (x >>> 13)) * 1274126177
      return (((x ^ (x >>> 16)) >>> 0) / 4294967296) - 0.5
    }
    const luma = (o) => 0.299 * d[o] + 0.587 * d[o + 1] + 0.114 * d[o + 2]
    if (mode === 'halftone') {
      // 先取亮度（要在原图上按网格中心采样），再逐像素判断落不落在网点里
      const Y = new Uint8ClampedArray(N)
      for (let i = 0; i < N; i += 1) Y[i] = luma(i * 4)
      const cell = Math.max(4, Math.round(Math.min(w, h) / 110))
      const ca = Math.SQRT1_2
      const sa = Math.SQRT1_2
      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          const o = (y * w + x) * 4
          // 旋 45° 的网格坐标
          const u = x * ca + y * sa
          const v = -x * sa + y * ca
          const cu = (Math.floor(u / cell) + 0.5) * cell
          const cv = (Math.floor(v / cell) + 0.5) * cell
          const sx = clamp(Math.round(cu * ca - cv * sa), 0, w - 1)
          const sy = clamp(Math.round(cu * sa + cv * ca), 0, h - 1)
          const ink = 1 - Y[sy * w + sx] / 255
          const r = 0.62 * cell * Math.sqrt(clamp01(ink * 1.1))
          const inDot = Math.hypot(u - cu, v - cv) <= r
          const base = Y[y * w + x]
          // 网点外不是纯白，留一点原来的层次（像印在纸上）
          const m = inDot ? 0.18 : 0.78 + 0.22 * (base / 255)
          d[o] = paper[0] * m
          d[o + 1] = paper[1] * m
          d[o + 2] = paper[2] * m
        }
      }
      return
    }
    for (let i = 0; i < N; i += 1) {
      const o = i * 4
      const r = d[o]
      const g = d[o + 1]
      const b = d[o + 2]
      const y = 0.299 * r + 0.587 * g + 0.114 * b
      let R = r
      let G = g
      let B = b
      if (mode === 'mono') {
        const v = clamp(128 + (y - 128) * 1.12, 0, 255)
        R = G = B = v
      } else if (mode === 'duotone') {
        const t = clamp01(((y - 128) * 1.08 + 128) / 255)
        R = lerp(dark[0], light[0], t)
        G = lerp(dark[1], light[1], t)
        B = lerp(dark[2], light[2], t)
      } else if (mode === 'print') {
        const sat = 0.3
        const c = (v) => clamp(128 + (lerp(y, v, sat) - 128) * 1.14, 0, 255)
        // 乘上纸色（亮处发黄）、层次压成 8 档的感觉（不全压，留一半原值免得断层）
        R = (c(r) * paper[0]) / 255
        G = (c(g) * paper[1]) / 255
        B = (c(b) * paper[2]) / 255
        const q = (v) => lerp(v, Math.round(v / 32) * 32, 0.45)
        R = q(R)
        G = q(G)
        B = q(B)
        const n = noise(i) * 16
        R += n
        G += n
        B += n
      } else {
        // unify
        const sat = 0.82
        const c = (v) => clamp(128 + (lerp(y, v, sat) - 128) * 1.05, 0, 255)
        R = lerp(c(r), paper[0], 0.07)
        G = lerp(c(g), paper[1], 0.07)
        B = lerp(c(b), paper[2], 0.07)
        const n = noise(i) * 9
        R += n
        G += n
        B += n
      }
      d[o] = R
      d[o + 1] = G
      d[o + 2] = B
    }
  }

  // ── 配色档 ──────────────────────────────────────────────────────

  /**
   * 四档。和 shared/reelStyle.ts 的 REEL_LOOKS 对得上，但这里多了质感字段
   * （底怎么生成、颗粒多重、字的描边用什么色）。
   */
  /**
   * 质感字段（第二版加的）：
   * - stickerCut：贴纸白色模切边宽（px@1080，0 = 不加）。拼贴 / 橙底 UI 默认加（「剪下来贴上去」的感觉），深红抠像、纪录黑白不加；
   * - gradeBg / gradeSticker：真实照片底 / 贴纸默认怎么统一调色（见 TREATS）；纪录黑白整套去色；
   * - marker / strike：行内 ==荧光笔== / ~~删除线~~ 的颜色；stamp：印章色；duoDark / duoLight：双色调的暗部 / 亮部。
   */
  // The style catalog uses "ink-doc" and "orange-chat". The scene API
  // also accepts camel case. Resolve once for both timing and painting.
  function canonicalLook(value) {
    const key = String(value || '').replace(/[\s_-]+/g, '').toLowerCase()
    return Object.keys(LOOKS).find(k => k.toLowerCase() === key) || 'scrapbook'
  }
  const LOOKS = {
    scrapbook: {
      name: '复古拼贴',
      bg: '#5fbcd6', bg2: '#8fd3e4', paper: '#fbfaf6', ink: '#1a1a1a',
      accent: '#e8362c', accent2: '#f2c230',
      titleFill: '#e8362c', titleInner: '#ffffff', titleOuter: '#5a0b0b',
      grain: 0.14, display: '900 italic',
      stickerCut: 12, gradeBg: 'unify', gradeSticker: 'none',
      marker: '#f2c230', strike: '#1a1a1a', stamp: '#d62828', duoDark: '#5a0b0b', duoLight: '#fbe9c8'
    },
    crimson: {
      name: '深红抠像',
      bg: '#5e0b10', bg2: '#7d1419', paper: '#f2efe9', ink: '#f5f5f5',
      accent: '#19d119', accent2: '#f2c230',
      titleFill: '#f5f5f5', titleInner: '#f5f5f5', titleOuter: '#2a0406',
      grain: 0.12, display: '900',
      stickerCut: 0, gradeBg: 'unify', gradeSticker: 'none',
      marker: '#f2c230', strike: '#e8362c', stamp: '#f2c230', duoDark: '#2a0406', duoLight: '#f2efe9'
    },
    inkDoc: {
      name: '纪录黑白',
      bg: '#eceae5', bg2: '#dedbd3', paper: '#fbfaf6', ink: '#141414',
      accent: '#d62828', accent2: '#141414',
      titleFill: '#141414', titleInner: '#ffffff', titleOuter: '#6e6a63',
      grain: 0.1, display: '900',
      stickerCut: 0, gradeBg: 'mono', gradeSticker: 'mono',
      marker: '#f2d64b', strike: '#d62828', stamp: '#d62828', duoDark: '#141414', duoLight: '#fbfaf6'
    },
    orangeChat: {
      name: '橙底 UI',
      bg: '#e8590c', bg2: '#ff7a18', paper: '#17171a', ink: '#f8f8f8',
      accent: '#ff7a18', accent2: '#ffffff',
      titleFill: '#ff7a18', titleInner: '#ffd9b8', titleOuter: '#3a1403',
      grain: 0.13, display: '900 italic',
      stickerCut: 12, gradeBg: 'unify', gradeSticker: 'none',
      marker: '#ffe066', strike: '#17171a', stamp: '#ffffff', duoDark: '#3a1403', duoLight: '#ffd9b8'
    },
    // 下面两档对着参考片补的：Chanel 那条的暗场金字、高跟鞋那条的旧纸 + 黄橙字
    luxe: {
      name: '奢品暗金',
      bg: '#16130f', bg2: '#2a231a', paper: '#f4ecdc', ink: '#f4ecdc',
      accent: '#d4af37', accent2: '#e8362c',
      titleFill: '#f4ecdc', titleInner: '#f4ecdc', titleOuter: '#0d0b08',
      grain: 0.1, display: '900',
      stickerCut: 0, gradeBg: 'unify', gradeSticker: 'none',
      marker: '#d4af37', strike: '#e8362c', stamp: '#d4af37', duoDark: '#0d0b08', duoLight: '#f4ecdc'
    },
    vintage: {
      name: '复古纸本',
      bg: '#e9dfc7', bg2: '#d9cba8', paper: '#f6f0e1', ink: '#2b2118',
      accent: '#e0a526', accent2: '#c0392b',
      titleFill: '#f2b632', titleInner: '#fff6dc', titleOuter: '#3b2a12',
      grain: 0.16, display: '900',
      stickerCut: 10, gradeBg: 'print', gradeSticker: 'none',
      marker: '#f2d64b', strike: '#c0392b', stamp: '#c0392b', duoDark: '#2b2118', duoLight: '#f6f0e1'
    },
    /**
     * 第六版：动态排版（六条励志 / 观点口播 MG 逐帧看出来的那一路）。白色影棚底 + 一个绿色强调色 + 深灰字、
     * 小号灰色连接词；没有纸纹、颗粒、模切白边，贴纸不调色；60fps 平滑（koma 0）、不加整屏暗角（影棚底自己带）。
     * mute = 小号连接词的灰；koma / vignette 是这一档的默认（参数里写了照参数）。
     */
    kinetic: {
      name: '动态排版',
      bg: '#f7f7f5', bg2: '#d6d6d4', paper: '#ffffff', ink: '#262626', mute: '#8a8a8a',
      accent: '#14c25a', accent2: '#ff7a1a',
      titleFill: '#262626', titleInner: '#ffffff', titleOuter: '#262626',
      grain: 0, display: 'italic 800', koma: 0, vignette: 0,
      stickerCut: 0, gradeBg: 'none', gradeSticker: 'none',
      marker: '#14c25a', strike: '#262626', stamp: '#14c25a', duoDark: '#1d1d1d', duoLight: '#f2f2f0',
      /**
       * 聚焦跟拍在这一档的默认（cam 里写了照 cam）：参考片的字是按画面排好的，镜头只是推、停、再推，不把重点往中间拽、不歪。
       * 按剪贴簿的口径（往中心拉六成、每拍推一成、转 1 度），一句字 + 下面一个剪影的画面会被整体往上拽 0.17 个画面高、字顶着画面上沿。
       */
      focus: { center: 0.15, step: 0.04, tilt: 0 }
    }
  }
  const LOOK_KEYS = Object.keys(LOOKS)

  // ── 底 ──────────────────────────────────────────────────────────

  /**
   * 真实材质照片（resources/mg/textures，CC0，出处见那里的 NOTICE.md）。
   *
   * 用户原话：「现在的背景都是代码生成的纯色背景了」「总之不要全部都使用代码编写的底」。
   * 纸、牛皮纸、绒布、桌垫、木桌、大理石……这些「材质底」现在画的是真照片：除了天空都是无缝贴图，按原尺寸平铺，
   * 镜头摇多远都铺得满（不用镜像拼）；天空是一张透视展开的天空照，按整镜镜头走过的范围「填满」。
   * tile = 一块贴图在画面里多大（画面短边的倍数）；tone = 平均亮度（挑字色用）。
   * 图没加载出来（离线自检、文件被删）就退回程序画法，不出白屏。
   */
  const TEXTURES = {
    paper: { file: 'paper.jpg', tile: 1.25, tone: 0.736 },
    kraft: { file: 'kraft.jpg', tile: 1.25, tone: 0.55 },
    crumple: { file: 'crumple.jpg', tile: 1.3, tone: 0.873 },
    cardboard: { file: 'cardboard.jpg', tile: 1.2, tone: 0.581 },
    plaster: { file: 'plaster.jpg', tile: 1.3, tone: 0.829 },
    concrete: { file: 'concrete.jpg', tile: 1.4, tone: 0.723 },
    linen: { file: 'linen.jpg', tile: 0.62, tone: 0.755 },
    felt: { file: 'felt.jpg', tile: 0.7, tone: 0.63 },
    cork: { file: 'cork.jpg', tile: 0.8, tone: 0.559 },
    wood: { file: 'wood.jpg', tile: 1.5, tone: 0.507 },
    darkwood: { file: 'darkwood.jpg', tile: 1.5, tone: 0.217 },
    marble: { file: 'marble.jpg', tile: 1.6, tone: 0.684 },
    blackmarble: { file: 'blackmarble.jpg', tile: 1.6, tone: 0.244 },
    leather: { file: 'leather.jpg', tile: 0.8, tone: 0.097 },
    sky: { file: 'sky.jpg', cover: true, tone: 0.653 }
  }
  const TEXTURE_KEYS = Object.keys(TEXTURES)
  const TEXTURE_BASE = 'kb-mg://lib/mg/textures/'

  /**
   * 把一张材质贴图铺满 e.area（底这一层坐标里镜头看得到的那一块；不给 = 整个画面）。
   * o.tint + o.mode：'color' = 保留贴图的明暗、换成 tint 的颜色（彩色纸）；'overlay' = 先铺 tint 再把贴图叠上去（深色绒布 / 绿色桌垫，保留纹理）。
   * 返回 false = 贴图还没有（调用方退回程序画法）。
   */
  function paintTexture(e, key, o) {
    const T = TEXTURES[key]
    const im = T && e.tex ? e.tex(key) : null
    if (!im) return false
    const opts = o || {}
    const { ctx, W, H } = e
    const a = e.area || { x0: 0, y0: 0, x1: W, y1: H }
    const aw = Math.max(1, a.x1 - a.x0)
    const ah = Math.max(1, a.y1 - a.y0)
    const short = Math.min(W, H)
    ctx.save()
    if (opts.tint && opts.mode === 'overlay') {
      ctx.fillStyle = opts.tint
      ctx.fillRect(a.x0, a.y0, aw, ah)
      ctx.globalCompositeOperation = 'overlay'
      ctx.globalAlpha = opts.alpha === undefined ? 0.9 : opts.alpha
    }
    const tile = Math.max(64, (Number(opts.tile) > 0 ? Number(opts.tile) : T.tile || 1) * short)
    // 按 0,0 对齐的格子铺（同一镜里镜头怎么动，纹理都钉在底上不游走）；每块多画 1 像素，接缝不透光
    const i0 = Math.floor(a.x0 / tile)
    const j0 = Math.floor(a.y0 / tile)
    for (let j = j0; j * tile < a.y1; j += 1) for (let i = i0; i * tile < a.x1; i += 1) ctx.drawImage(im, i * tile, j * tile, tile + 1, tile + 1)
    ctx.restore()
    if (opts.tint && opts.mode === 'color') {
      ctx.save()
      ctx.globalCompositeOperation = 'color'
      ctx.globalAlpha = opts.alpha === undefined ? 0.85 : opts.alpha
      ctx.fillStyle = opts.tint
      ctx.fillRect(a.x0, a.y0, aw, ah)
      ctx.restore()
    }
    return true
  }

  /** 一层细网格线（桌垫 / 方格纸）：按 0,0 对齐、铺满 e.area；layers = [[透明度, 每几格一条]] */
  function gridLines(e, step, layers, color) {
    const { ctx, W } = e
    const a = e.area || { x0: 0, y0: 0, x1: e.W, y1: e.H }
    for (const [alpha, every] of layers) {
      const s = step * every
      ctx.strokeStyle = rgba(color, alpha)
      ctx.lineWidth = Math.max(1, W * (every > 1 ? 0.0018 : 0.0011))
      ctx.beginPath()
      for (let x = Math.floor(a.x0 / s) * s + step * 0.5; x < a.x1; x += s) {
        ctx.moveTo(x, a.y0)
        ctx.lineTo(x, a.y1)
      }
      for (let y = Math.floor(a.y0 / s) * s + step * 0.5; y < a.y1; y += s) {
        ctx.moveTo(a.x0, y)
        ctx.lineTo(a.x1, y)
      }
      ctx.stroke()
    }
  }

  /** 一张照片「填满」一块矩形（不拉变形），返回画在哪：{ x, y, w, h } */
  function coverRect(img, R) {
    const iw = img.videoWidth || img.naturalWidth || img.width || 1
    const ih = img.videoHeight || img.naturalHeight || img.height || 1
    const k = Math.max(R.w / iw, R.h / ih)
    const w = iw * k
    const h = ih * k
    return { x: R.x + (R.w - w) / 2, y: R.y + (R.h - h) / 2, w, h }
  }

  /**
   * 照片 / 天空这种不能平铺的底：按整镜镜头走过的范围（e.extent，挂载时按这一镜的镜头算好）「填满」，
   * 镜头偶尔看到范围外面（甩镜、推镜穿越）再按这张填满的图镜像拼过去 —— 一定铺得满，不会露出页面的白底。
   */
  function paintCover(e, img) {
    const { ctx, W, H } = e
    const ext = e.extent || { x0: 0, y0: 0, x1: W, y1: H }
    const R = coverRect(img, { x: ext.x0, y: ext.y0, w: Math.max(1, ext.x1 - ext.x0), h: Math.max(1, ext.y1 - ext.y0) })
    const a = e.area || ext
    const i0 = clamp(Math.floor((a.x0 - R.x) / R.w), -4, 4)
    const i1 = clamp(Math.floor((a.x1 - 0.5 - R.x) / R.w), -4, 4)
    const j0 = clamp(Math.floor((a.y0 - R.y) / R.h), -4, 4)
    const j1 = clamp(Math.floor((a.y1 - 0.5 - R.y) / R.h), -4, 4)
    for (let j = j0; j <= j1; j += 1) {
      for (let i = i0; i <= i1; i += 1) {
        const fx = ((i % 2) + 2) % 2 === 1
        const fy = ((j % 2) + 2) % 2 === 1
        ctx.save()
        ctx.translate(R.x + i * R.w + (fx ? R.w : 0), R.y + j * R.h + (fy ? R.h : 0))
        ctx.scale(fx ? -1 : 1, fy ? -1 : 1)
        ctx.drawImage(img, i || j ? -1 : 0, i || j ? -1 : 0, R.w + (i || j ? 2 : 0), R.h + (i || j ? 2 : 0))
        ctx.restore()
      }
    }
  }

  /** 一个颜色是不是「有颜色」（饱和度够）：中性的纸色就不往纸上染色 */
  const colorful = (hex) => {
    const c = hex2rgb(hex)
    return Math.max(...c) - Math.min(...c) > 40
  }

  /**
   * 底的生成器。`asset` 用素材库里的真实照片；纸 / 牛皮纸 / 绒布 / 桌垫 / 木桌 / 大理石……这些材质底画的是 TEXTURES 里的真实材质照片；
   * 纯色卡、放射光芒、同心波纹、上下两色、黑板、聚光舞台是程序画的（program: true）—— 只在模型点名时用，程序不会自己挑。
   * tiled：无缝贴图平铺；cover：照片按整镜范围填满；其余按画面大小画、镜头看到外面就镜像拼。
   */
  const BGS = {
    asset: {
      name: '真实素材',
      desc: '一张图片 / 视频帧铺满当底（场景照、实景、真材质）',
      cover: true,
      draw(e) {
        const img = e.img(e.spec.asset)
        if (!img) {
          BGS.paper.draw(e)
          return
        }
        paintCover(e, img)
      }
    },
    sky: {
      name: '天空云',
      desc: '真实的蓝天白云照片（透视展开的天空，按整镜范围填满）',
      cover: true,
      tex: 'sky',
      draw(e) {
        const sky = e.tex ? e.tex('sky') : null
        if (sky) {
          paintCover(e, sky)
          if (e.spec.tint) {
            const { ctx } = e
            const a = e.area || { x0: 0, y0: 0, x1: e.W, y1: e.H }
            ctx.save()
            ctx.globalCompositeOperation = 'color'
            ctx.globalAlpha = 0.6
            ctx.fillStyle = e.spec.tint
            ctx.fillRect(a.x0, a.y0, a.x1 - a.x0, a.y1 - a.y0)
            ctx.restore()
          }
          return
        }
        const { ctx, W, H, seed } = e
        /**
         * 底的颜色跟**材质**走，不跟配色档走：天空就是蓝的、绒布就是深红、桌垫就是深绿。
         * 第一版跟着配色档的底色，出图一看复古拼贴档的「绒布」是蓝的 —— 参考片里同一套配色下，
         * 蓝天、深红绒布、深绿桌垫是轮着用的，换底就是换材质的颜色。要别的颜色给 tint。
         */
        const top = e.spec.tint || '#4aaed0'
        const g = ctx.createLinearGradient(0, 0, 0, H)
        g.addColorStop(0, top)
        g.addColorStop(1, mix(top, '#ffffff', 0.35))
        ctx.fillStyle = g
        ctx.fillRect(0, 0, W, H)
        for (let i = 0; i < 9; i += 1) {
          const cx = W * rnd(seed, i, 1)
          const cy = H * (0.35 + 0.6 * rnd(seed, i, 2))
          const r = Math.max(W, H) * (0.08 + 0.12 * rnd(seed, i, 3))
          const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r)
          rg.addColorStop(0, rgba('#ffffff', 0.75))
          rg.addColorStop(1, rgba('#ffffff', 0))
          ctx.fillStyle = rg
          ctx.beginPath()
          ctx.arc(cx, cy, r, 0, TAU)
          ctx.fill()
        }
      }
    },
    velvet: {
      name: '绒布',
      desc: '深色绒布 / 丝绒桌面（真实布纹照片染成深红，tint 换颜色）',
      tiled: true,
      tex: 'felt',
      draw(e) {
        if (paintTexture(e, 'felt', { tint: e.spec.tint || '#5e0b10', mode: 'overlay', alpha: 0.85 })) return
        const { ctx, W, H, seed } = e
        ctx.fillStyle = e.spec.tint || '#5e0b10'
        ctx.fillRect(0, 0, W, H)
        const rg = ctx.createRadialGradient(W * 0.5, H * 0.42, 0, W * 0.5, H * 0.42, Math.max(W, H) * 0.7)
        rg.addColorStop(0, rgba('#ffffff', 0.13))
        rg.addColorStop(1, rgba('#000000', 0.3))
        ctx.fillStyle = rg
        ctx.fillRect(0, 0, W, H)
        // 绒毛：一层极细的斜向短线
        ctx.strokeStyle = rgba('#ffffff', 0.025)
        ctx.lineWidth = Math.max(1, W * 0.0015)
        for (let i = 0; i < 220; i += 1) {
          const x = W * rnd(seed, i, 4)
          const y = H * rnd(seed, i, 5)
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.lineTo(x + W * 0.012, y + H * 0.004)
          ctx.stroke()
        }
      }
    },
    mat: {
      name: '桌垫',
      desc: '绿色切割垫 / 桌面（真实毛毡照片染成深绿 + 一层细网格，tint 换颜色）',
      tiled: true,
      tex: 'felt',
      draw(e) {
        if (paintTexture(e, 'felt', { tint: e.spec.tint || '#1f5229', mode: 'overlay', alpha: 0.85 })) {
          gridLines(e, Math.min(e.W, e.H) / 12, [[0.07, 1]], '#ffffff')
          return
        }
        const { ctx, W, H } = e
        ctx.fillStyle = e.spec.tint || '#1f5229'
        ctx.fillRect(0, 0, W, H)
        const step = Math.max(W, H) / 22
        ctx.strokeStyle = rgba('#ffffff', 0.07)
        ctx.lineWidth = 1
        ctx.beginPath()
        for (let x = 0; x < W; x += step) {
          ctx.moveTo(x, 0)
          ctx.lineTo(x, H)
        }
        for (let y = 0; y < H; y += step) {
          ctx.moveTo(0, y)
          ctx.lineTo(W, y)
        }
        ctx.stroke()
        const rg = ctx.createRadialGradient(W * 0.5, H * 0.4, 0, W * 0.5, H * 0.4, Math.max(W, H) * 0.72)
        rg.addColorStop(0, rgba('#ffffff', 0.08))
        rg.addColorStop(1, rgba('#000000', 0.34))
        ctx.fillStyle = rg
        ctx.fillRect(0, 0, W, H)
      }
    },
    paper: {
      name: '纸',
      desc: '真实的米白纸面照片（配色档的底色有颜色时染成那个颜色，tint 换颜色），最素的底',
      tiled: true,
      tex: 'paper',
      draw(e) {
        const tint = e.spec.tint || (colorful(e.look.bg) ? e.look.bg : '')
        if (paintTexture(e, 'paper', tint ? { tint, mode: 'color', alpha: 0.8 } : {})) return
        const { ctx, W, H, look } = e
        ctx.fillStyle = e.spec.tint || look.bg
        ctx.fillRect(0, 0, W, H)
        const g = ctx.createLinearGradient(0, 0, W, H)
        g.addColorStop(0, rgba('#ffffff', 0.12))
        g.addColorStop(1, rgba('#000000', 0.1))
        ctx.fillStyle = g
        ctx.fillRect(0, 0, W, H)
      }
    },
    card: {
      name: '纯色卡',
      desc: '一整屏强调色（结论页 / 数字页；程序画的，点名才用）',
      program: true,
      draw(e) {
        const { ctx, W, H, look } = e
        ctx.fillStyle = e.spec.tint || look.accent
        ctx.fillRect(0, 0, W, H)
      }
    },
    /*
     * 下面六种是对着七条参考片补的（以前只有 NVIDIA 那条里的天空 / 绒布 / 桌垫）：
     * Chanel 的放射暗场、巴菲特那条的红白同心波纹、高跟鞋开场的方格纸、Chanel「PRICE HIKE」的上白下黑、
     * 「Back Then」的黑板、舞台 / 展台的聚光。颜色都能用 tint / tint2 换。
     */
    burst: {
      name: '放射光芒',
      desc: '从一点放射出去的两色光芒条，中心亮四周暗（揭晓、强调一个物件；程序画的，点名才用）',
      program: true,
      draw(e) {
        const { ctx, W, H, seed } = e
        const base = e.spec.tint || '#1d1c21'
        const ray = e.spec.tint2 || mix(base, '#ffffff', 0.13)
        const at = (v, def) => (Number.isFinite(Number(v)) ? Number(v) : def)
        const cx = W * at(e.spec.cx, 0.5)
        const cy = H * at(e.spec.cy, 0.44)
        const n = clamp(Math.round(at(e.spec.rays, 20)), 6, 48)
        ctx.fillStyle = base
        ctx.fillRect(0, 0, W, H)
        const R = Math.hypot(W, H) * 1.2
        const rot = rnd(seed, 1, 61) * TAU
        ctx.fillStyle = ray
        for (let i = 0; i < n; i += 1) {
          const a0 = rot + (i / n) * TAU
          const a1 = a0 + (TAU / n) * 0.5
          ctx.beginPath()
          ctx.moveTo(cx, cy)
          ctx.lineTo(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R)
          ctx.lineTo(cx + Math.cos(a1) * R, cy + Math.sin(a1) * R)
          ctx.closePath()
          ctx.fill()
        }
        const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.75)
        rg.addColorStop(0, rgba('#ffffff', 0.12))
        rg.addColorStop(1, rgba('#000000', 0.5))
        ctx.fillStyle = rg
        ctx.fillRect(0, 0, W, H)
      }
    },
    ripple: {
      name: '同心波纹',
      desc: '两色同心的剪纸波纹（一圈圈不规则的环、每圈带一点厚度影子），中间放人 / 物件（程序画的，点名才用）',
      program: true,
      draw(e) {
        const { ctx, W, H, seed } = e
        const a = e.spec.tint || '#c8102e'
        const b = e.spec.tint2 || '#f4f1ea'
        const at = (v, def) => (Number.isFinite(Number(v)) ? Number(v) : def)
        const cx = W * at(e.spec.cx, 0.5)
        const cy = H * at(e.spec.cy, 0.46)
        ctx.fillStyle = b
        ctx.fillRect(0, 0, W, H)
        const R = Math.hypot(W, H) * 0.62
        const rings = 9
        for (let k = rings; k >= 1; k -= 1) {
          const r = (R * k) / rings
          const p1 = rnd(seed, k, 71) * TAU
          const p2 = rnd(seed, k, 72) * TAU
          ctx.beginPath()
          for (let j = 0; j <= 72; j += 1) {
            const th = (j / 72) * TAU
            const wob = 1 + 0.06 * Math.sin(th * 3 + p1) + 0.03 * Math.sin(th * 7 + p2)
            const x = cx + Math.cos(th) * r * wob
            const y = cy + Math.sin(th) * r * wob * 1.1
            if (j) ctx.lineTo(x, y)
            else ctx.moveTo(x, y)
          }
          ctx.closePath()
          ctx.save()
          ctx.shadowColor = rgba('#000000', 0.26)
          ctx.shadowBlur = W * 0.012
          ctx.shadowOffsetY = W * 0.004
          ctx.fillStyle = k % 2 ? a : b
          ctx.fill()
          ctx.restore()
        }
      }
    },
    grid: {
      name: '方格纸',
      desc: '真实纸面照片 + 一层方格线（剪报、草稿、桌面拼贴的底）',
      tiled: true,
      tex: 'paper',
      draw(e) {
        if (paintTexture(e, 'paper', e.spec.tint ? { tint: e.spec.tint, mode: 'color', alpha: 0.7 } : {})) {
          const step = Math.max(e.W, e.H) / 30
          gridLines(e, step, [[0.2, 1], [0.32, 5]], e.spec.line || '#6b7a8f')
          return
        }
        const { ctx, W, H, seed } = e
        ctx.fillStyle = e.spec.tint || '#ecebe5'
        ctx.fillRect(0, 0, W, H)
        const line = e.spec.line || '#6b7a8f'
        const step = Math.max(W, H) / 30
        for (const [alpha, every] of [[0.2, 1], [0.32, 5]]) {
          ctx.strokeStyle = rgba(line, alpha)
          ctx.lineWidth = Math.max(1, W * (every > 1 ? 0.0018 : 0.0011))
          ctx.beginPath()
          for (let x = step * 0.5; x < W; x += step * every) {
            ctx.moveTo(x, 0)
            ctx.lineTo(x, H)
          }
          for (let y = step * 0.5; y < H; y += step * every) {
            ctx.moveTo(0, y)
            ctx.lineTo(W, y)
          }
          ctx.stroke()
        }
        for (let i = 0; i < 5; i += 1) {
          const x = W * rnd(seed, i, 75)
          const y = H * rnd(seed, i, 76)
          const r = Math.max(W, H) * (0.05 + 0.1 * rnd(seed, i, 77))
          const sg = ctx.createRadialGradient(x, y, 0, x, y, r)
          sg.addColorStop(0, rgba('#7a6a48', 0.07))
          sg.addColorStop(1, rgba('#7a6a48', 0))
          ctx.fillStyle = sg
          ctx.fillRect(x - r, y - r, r * 2, r * 2)
        }
        const rg = ctx.createRadialGradient(W * 0.5, H * 0.45, Math.min(W, H) * 0.3, W * 0.5, H * 0.45, Math.max(W, H) * 0.75)
        rg.addColorStop(0, rgba('#000000', 0))
        rg.addColorStop(1, rgba('#000000', 0.26))
        ctx.fillStyle = rg
        ctx.fillRect(0, 0, W, H)
      }
    },
    split: {
      name: '上下两色',
      desc: '上下两块颜色（默认上白下黑），人 / 物件跨着分界线站；at 调分界线高度（0.15–0.85）、angle 让分界线斜着切（-60–60 度，动态排版里绿 / 黑的对角块）；程序画的，点名才用',
      program: true,
      draw(e) {
        const { ctx, W, H } = e
        const top = e.spec.tint || '#f2f0eb'
        const bottom = e.spec.tint2 || '#151515'
        const at = clamp(Number(e.spec.at) > 0 ? Number(e.spec.at) : 0.5, 0.15, 0.85)
        const y = H * at
        const ang = clamp(Number(e.spec.angle) || 0, -60, 60)
        if (Math.abs(ang) > 0.5) {
          // 斜切：分界线过 (W/2, y)、斜 ang 度（正 = 右边高），两块纯色、不加明暗（参考片的对角块就是平涂）
          const dy = Math.tan((ang * Math.PI) / 180) * (W / 2)
          ctx.fillStyle = top
          ctx.fillRect(0, 0, W, H)
          ctx.fillStyle = bottom
          ctx.beginPath()
          ctx.moveTo(-2, y + dy)
          ctx.lineTo(W + 2, y - dy)
          ctx.lineTo(W + 2, H + 2)
          ctx.lineTo(-2, H + 2)
          ctx.closePath()
          ctx.fill()
          return
        }
        ctx.fillStyle = top
        ctx.fillRect(0, 0, W, y)
        ctx.fillStyle = bottom
        ctx.fillRect(0, y, W, H - y)
        const g = ctx.createLinearGradient(0, 0, 0, y)
        g.addColorStop(0, rgba('#000000', 0.08))
        g.addColorStop(1, rgba('#ffffff', 0.06))
        ctx.fillStyle = g
        ctx.fillRect(0, 0, W, y)
        const g2 = ctx.createLinearGradient(0, y, 0, H)
        g2.addColorStop(0, rgba('#ffffff', 0.06))
        g2.addColorStop(1, rgba('#000000', 0.28))
        ctx.fillStyle = g2
        ctx.fillRect(0, y, W, H - y)
      }
    },
    chalk: {
      name: '黑板',
      desc: '墨绿黑板，粉笔擦过的痕迹和粉笔灰（手写大字、年代、「当年」那种的底；程序画的，点名才用）',
      program: true,
      draw(e) {
        const { ctx, W, H, seed } = e
        ctx.fillStyle = e.spec.tint || '#2d4a39'
        ctx.fillRect(0, 0, W, H)
        for (let i = 0; i < 14; i += 1) {
          const x = W * rnd(seed, i, 81)
          const y = H * rnd(seed, i, 82)
          const rw = W * (0.25 + 0.35 * rnd(seed, i, 83))
          const rh = H * (0.03 + 0.05 * rnd(seed, i, 84))
          ctx.save()
          ctx.translate(x, y)
          ctx.rotate((rnd(seed, i, 85) - 0.5) * 0.5)
          ctx.scale(1, rh / rw)
          const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, rw)
          sg.addColorStop(0, rgba('#ffffff', 0.07))
          sg.addColorStop(1, rgba('#ffffff', 0))
          ctx.fillStyle = sg
          ctx.beginPath()
          ctx.arc(0, 0, rw, 0, TAU)
          ctx.fill()
          ctx.restore()
        }
        const dot = Math.max(1, W / 540)
        ctx.fillStyle = rgba('#ffffff', 0.06)
        for (let i = 0; i < 260; i += 1) ctx.fillRect(W * rnd(seed, i, 86), H * rnd(seed, i, 87), dot, dot)
        const rg = ctx.createRadialGradient(W * 0.5, H * 0.45, Math.min(W, H) * 0.25, W * 0.5, H * 0.45, Math.max(W, H) * 0.75)
        rg.addColorStop(0, rgba('#000000', 0))
        rg.addColorStop(1, rgba('#000000', 0.38))
        ctx.fillStyle = rg
        ctx.fillRect(0, 0, W, H)
      }
    },
    /*
     * 第七版：对着 22 条参考片补的四种程序底 —— Gucci 那条的品牌条纹旗（墨绿底一条酒红竖条）/ 蓝白斜条纹、野餐格子布，
     * 金币那条物件背后的弧形点阵墙，Michelin 那条铺满底的重复暗字。颜色都按 tint / tint2 换。
     */
    stripes: {
      name: '条纹',
      desc: '条纹底：count:1 是品牌条纹旗（tint 底色 + 中间一条 tint2 竖条），多条是斜条纹（angle 角度、width 条宽）。程序画的，点名才用',
      program: true,
      draw(e) {
        const { ctx, W, H, look } = e
        const s = e.spec
        const c1 = colorOf(s.tint, look, '#13472f')
        const c2 = colorOf(s.tint2, look, '#7a1424')
        ctx.fillStyle = c1
        ctx.fillRect(0, 0, W, H)
        const n = Number(s.count) > 0 ? clamp(Math.round(Number(s.count)), 1, 40) : 9
        const ang = ((Number.isFinite(Number(s.angle)) ? Number(s.angle) : n === 1 ? 0 : 45) * Math.PI) / 180
        const L = Math.hypot(W, H) * 1.2
        const step = n === 1 ? 0 : L / n
        const sw = Number(s.width) > 0 ? clamp(Number(s.width), 0.01, 0.9) * Math.min(W, H) : n === 1 ? W * 0.16 : step * 0.5
        ctx.save()
        ctx.translate(W / 2, H / 2)
        ctx.rotate(ang)
        ctx.fillStyle = c2
        if (n === 1) ctx.fillRect(-sw / 2, -L / 2, sw, L)
        else for (let i = 0; i < n; i += 1) ctx.fillRect(-L / 2 + i * step, -L / 2, sw, L)
        ctx.restore()
        // 一层很淡的织物纹（不是纯平涂的色块）
        ctx.save()
        ctx.globalAlpha = 0.06
        ctx.fillStyle = '#000000'
        for (let y = 0; y < H; y += 6) ctx.fillRect(0, y, W, 2)
        ctx.restore()
      }
    },
    gingham: {
      name: '格子布',
      desc: '野餐格子布（白 + tint 两色，交叉处深一档，带布纹）；cell 格子大小（短边的比例，默认 0.08）。程序画的，点名才用',
      program: true,
      draw(e) {
        const { ctx, W, H, look } = e
        const s = e.spec
        const c = colorOf(s.tint, look, '#c8202b')
        const base = colorOf(s.tint2, look, '#f6f1e8')
        const cell = Math.min(W, H) * (Number(s.cell) > 0 ? clamp(Number(s.cell), 0.02, 0.3) : 0.08)
        ctx.fillStyle = base
        ctx.fillRect(0, 0, W, H)
        ctx.save()
        ctx.translate(W / 2, H / 2)
        ctx.rotate(((Number(s.angle) || 0) * Math.PI) / 180)
        const L = Math.hypot(W, H)
        ctx.fillStyle = rgba(c, 0.55)
        for (let x = -L; x < L; x += cell * 2) ctx.fillRect(x, -L, cell, L * 2)
        for (let y = -L; y < L; y += cell * 2) ctx.fillRect(-L, y, L * 2, cell)
        ctx.restore()
        ctx.save()
        ctx.globalAlpha = 0.08
        ctx.strokeStyle = '#000000'
        ctx.lineWidth = 1
        ctx.beginPath()
        for (let y = 0; y < H; y += 3) {
          ctx.moveTo(0, y)
          ctx.lineTo(W, y)
        }
        ctx.stroke()
        ctx.restore()
      }
    },
    dots: {
      name: '点阵墙',
      desc: '暗场 + 一面往后弯的弧形点阵墙，中间（cx / cy）亮、往外暗 —— 物件站在一面 LED 墙前面。tint 底色、tint2 点的颜色、pitch 点距（短边比例）。程序画的，点名才用',
      program: true,
      draw(e) {
        const { ctx, W, H, look } = e
        const s = e.spec
        ctx.fillStyle = colorOf(s.tint, look, '#0d0d0f')
        ctx.fillRect(0, 0, W, H)
        const dot = colorOf(s.tint2, look, '#ffcf6b')
        const pitch = Math.min(W, H) * (Number(s.pitch) > 0 ? clamp(Number(s.pitch), 0.008, 0.08) : 0.022)
        const cx = W * (Number.isFinite(Number(s.cx)) ? Number(s.cx) : 0.5)
        const cy = H * (Number.isFinite(Number(s.cy)) ? Number(s.cy) : 0.48)
        const R = Math.max(W, H) * 0.62
        ctx.fillStyle = dot
        for (let y = pitch / 2; y < H; y += pitch) {
          for (let x = pitch / 2; x < W; x += pitch) {
            // 弧面：离中线越远，行往下弯一点、点越小（墙往后退）
            const u = (x - W / 2) / (W / 2)
            const yy = y + u * u * pitch * 2.2
            const d = Math.hypot(x - cx, yy - cy) / R
            const a = clamp01(1 - d) ** 1.6
            if (a < 0.02) continue
            ctx.globalAlpha = a
            ctx.beginPath()
            ctx.arc(x, yy, pitch * 0.17 * (1 - 0.35 * u * u), 0, TAU)
            ctx.fill()
          }
        }
        ctx.globalAlpha = 1
      }
    },
    wordwall: {
      name: '重复字纹',
      desc: '一个词重复铺满整个底（暗字压在暗底上，Michelin「PROBLEM」那种），text 写那个词、tint 底色、tint2 字色、angle 斜着铺。程序画的，点名才用',
      program: true,
      draw(e) {
        const { ctx, W, H, look } = e
        const s = e.spec
        ctx.fillStyle = colorOf(s.tint, look, '#121212')
        ctx.fillRect(0, 0, W, H)
        const word = strOf(s.text) || 'REEL'
        const size = Math.min(W, H) * (Number(s.size) > 0 ? clamp(Number(s.size), 0.04, 0.4) : 0.11)
        ctx.save()
        ctx.translate(W / 2, H / 2)
        ctx.rotate(((Number(s.angle) || 0) * Math.PI) / 180)
        ctx.font = `900 ${size.toFixed(1)}px ${BLOCK_FAMILY}`
        ctx.textBaseline = 'middle'
        ctx.fillStyle = colorOf(s.tint2, look, '#2a2a2a')
        const ww = ctx.measureText(`${word} `).width || size * 3
        const L = Math.hypot(W, H)
        let row = 0
        for (let y = -L / 2; y < L / 2; y += size * 1.05, row += 1) {
          for (let x = -L / 2 - (row % 2) * ww * 0.5; x < L / 2; x += ww) ctx.fillText(word, x, y)
        }
        ctx.restore()
      }
    },
    spot: {
      name: '聚光舞台',
      desc: '暗场 + 从顶上打下来的光束、地上一圈光斑（主角站在光里：揭晓、展台、颁奖）；beams 1–4 束，floor 地面高度（程序画的，点名才用）',
      program: true,
      draw(e) {
        const { ctx, W, H, seed } = e
        const light = e.spec.tint2 || '#fff1d6'
        ctx.fillStyle = e.spec.tint || '#131116'
        ctx.fillRect(0, 0, W, H)
        const n = clamp(Math.round(Number(e.spec.beams) || 2), 1, 4)
        const floorY = H * (Number(e.spec.floor) > 0 ? clamp(Number(e.spec.floor), 0.4, 0.95) : 0.74)
        const fg = ctx.createLinearGradient(0, floorY - H * 0.05, 0, H)
        fg.addColorStop(0, rgba(light, 0))
        fg.addColorStop(0.2, rgba(light, 0.06))
        fg.addColorStop(1, rgba('#000000', 0.25))
        ctx.fillStyle = fg
        ctx.fillRect(0, floorY - H * 0.05, W, H - floorY + H * 0.05)
        ctx.save()
        ctx.globalCompositeOperation = 'screen'
        for (let i = 0; i < n; i += 1) {
          const sx = W * (n === 1 ? 0.5 : 0.18 + (0.64 * i) / (n - 1)) + W * 0.03 * rsym(seed, i, 91)
          const tx = W * 0.5 + (sx - W * 0.5) * 0.3
          const half = W * (0.2 + 0.05 * rnd(seed, i, 92))
          const g = ctx.createLinearGradient(0, 0, 0, floorY)
          g.addColorStop(0, rgba(light, 0.4))
          g.addColorStop(1, rgba(light, 0.05))
          ctx.fillStyle = g
          ctx.beginPath()
          ctx.moveTo(sx - W * 0.015, -2)
          ctx.lineTo(sx + W * 0.015, -2)
          ctx.lineTo(tx + half, floorY)
          ctx.lineTo(tx - half, floorY)
          ctx.closePath()
          ctx.fill()
        }
        ctx.save()
        ctx.translate(W * 0.5, floorY)
        ctx.scale(1, 0.22)
        const pg = ctx.createRadialGradient(0, 0, 0, 0, 0, W * 0.38)
        pg.addColorStop(0, rgba(light, 0.5))
        pg.addColorStop(1, rgba(light, 0))
        ctx.fillStyle = pg
        ctx.beginPath()
        ctx.arc(0, 0, W * 0.38, 0, TAU)
        ctx.fill()
        ctx.restore()
        ctx.restore()
        const rg = ctx.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.3, W * 0.5, H * 0.5, Math.max(W, H) * 0.72)
        rg.addColorStop(0, rgba('#000000', 0))
        rg.addColorStop(1, rgba('#000000', 0.45))
        ctx.fillStyle = rg
        ctx.fillRect(0, 0, W, H)
      }
    }
  }
  /**
   * 第四版补的真实材质底（都是 TEXTURES 里的照片）：牛皮纸、揉皱的纸、纸板、白墙、水泥、亚麻布、毛毡、软木板、
   * 浅 / 深木桌、白 / 黑大理石、黑皮革。tint 给了就按 tint 染色（保留纹理的明暗）。
   */
  const MATERIALS = [
    ['kraft', '牛皮纸', '黄褐色牛皮纸（复古、手工、品牌史）'],
    ['crumple', '揉皱的纸', '揉过又摊平的白纸（草稿、回忆、「当年」）'],
    ['cardboard', '纸板', '黄色纸板，有几处擦痕（快递、仓库、拼贴）'],
    ['plaster', '白墙', '粗糙的白色墙面（干净、高级的讲解底）'],
    ['concrete', '水泥', '浅灰水泥 / 清水墙（工业、科技、冷静）'],
    ['linen', '亚麻布', '米白亚麻布纹（生活、美妆、温柔）'],
    ['felt', '毛毡', '浅灰毛毡（中性的布面，tint 染成任何颜色的布）'],
    ['cork', '软木板', '软木留言板（钉照片、钉剪报、调查板）'],
    ['wood', '木桌', '浅色木纹桌面（俯拍桌面、办公、手作）'],
    ['darkwood', '深色木桌', '深胡桃木桌面（书房、历史、奢品）'],
    ['marble', '白大理石', '白底灰纹大理石（奢品、珠宝、美妆）'],
    ['blackmarble', '黑大理石', '黑底白纹大理石（奢品暗场、高端）'],
    ['leather', '黑皮革', '黑色皮革（奢品、钱包、高端暗场）']
  ]
  for (const [key, name, desc] of MATERIALS) {
    BGS[key] = {
      name,
      desc: `${desc}，真实材质照片`,
      tiled: true,
      tex: key,
      draw(e) {
        if (paintTexture(e, key, e.spec.tint ? { tint: e.spec.tint, mode: 'color', alpha: 0.75 } : {})) return
        // 贴图没有（离线自检）：按贴图的平均亮度铺一块
        const { ctx, W, H } = e
        const v = Math.round(255 * TEXTURES[key].tone)
        ctx.fillStyle = e.spec.tint || `rgb(${v},${v},${v})`
        ctx.fillRect(0, 0, W, H)
      }
    }
  }
  /**
   * 第六版：影棚 —— 动态排版风的底。参考片里几乎每一幕都是它：中心亮、四周压暗的一大团柔光（像无缝背景纸打了一盏柔光），
   * 白的、整屏绿的、黑的都有。tint 中心色（默认配色档的底色），tint2 四周的颜色（不写按中心色压暗），edge 0–1 暗角深浅（默认 0.5）。
   */
  BGS.studio = {
    name: '影棚',
    desc: '中心亮、四周暗的柔光底（动态排版风的底）：tint 中心色（白 / 强调色绿 / 黑都行），edge 0–1 调四周压多暗（程序画的，点名才用）',
    program: true,
    draw(e) {
      const { ctx, W, H, look } = e
      const c = e.spec.tint || look.bg
      const k = e.spec.edge === undefined || e.spec.edge === null || e.spec.edge === '' ? 0.5 : clamp(Number(e.spec.edge) || 0, 0, 1)
      const outer = e.spec.tint2 || mix(c, '#000000', (lumOf(c) > 0.6 ? 0.36 : 0.62) * k + 0.03)
      ctx.fillStyle = outer
      ctx.fillRect(0, 0, W, H)
      // 竖屏是一个竖着的椭圆光团、横屏横着：按画幅压扁一张圆形渐变
      const cx = W * 0.5
      const cy = H * 0.47
      const rx = W * 0.7
      const ry = H * 0.66
      ctx.save()
      ctx.translate(cx, cy)
      ctx.scale(1, ry / rx)
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx)
      g.addColorStop(0, c)
      g.addColorStop(0.42, c)
      g.addColorStop(0.78, mix(c, outer, 0.55))
      g.addColorStop(1, outer)
      ctx.fillStyle = g
      ctx.fillRect(-rx * 1.6, -rx * 1.6, rx * 3.2, rx * 3.2)
      ctx.restore()
    }
  }
  const BG_KEYS = Object.keys(BGS)
  /** 程序画的底（只在模型点名时用，程序自己挑底时不会挑它们） */
  const PROGRAM_BGS = new Set(BG_KEYS.filter((k) => BGS[k].program))

  // ── 镜头运动 ────────────────────────────────────────────────────

  /**
   * 镜头运动。focus 是默认，也是这一套真正的运镜（见文件头「镜头怎么动」和下面的 focusPlan）。
   *
   * 其余几种是第一版留下的**匀速小运动**（0→1 的线性进度推出来的变换），amount 1.00→1.04 这一档、
   * 别超过 0.12。没有重点可跟、只想让底慢慢动的时候还能用；纯文字页用 still。
   */
  const CAMS = {
    focus: { name: '聚焦跟拍' },
    push: { name: '缓推', get: (p, a) => ({ s: 1 + a * p, x: 0, y: 0, r: 0 }) },
    pull: { name: '缓拉', get: (p, a) => ({ s: 1 + a - a * p, x: 0, y: 0, r: 0 }) },
    drift: { name: '横移', get: (p, a, d) => ({ s: 1 + a * 0.4, x: (-a + 2 * a * p) * d, y: 0, r: 0 }) },
    rise: { name: '上移', get: (p, a) => ({ s: 1 + a * 0.5, x: 0, y: a * 0.6 - a * 1.2 * p, r: 0 }) },
    orbit: { name: '轻转', get: (p, a, d) => ({ s: 1 + a * 0.5, x: 0, y: 0, r: (-a + 2 * a * p) * 40 * d }) },
    still: { name: '不动', get: () => ({ s: 1, x: 0, y: 0, r: 0 }) }
  }
  const CAM_KEYS = Object.keys(CAMS)

  /** 层的视差倍率：越近越大 */
  /**
   * near（第五版）：贴着镜头的前景道具 —— 画在所有东西前面、视差最大、默认虚焦（blur 0–1 调）。
   * 参考片汽车史那条：桌上的台灯虚着挡在前景，镜头一推一摇它就从前面掠过去。
   */
  const LAYERS = { bg: 0.35, mid: 1, fg: 1.7, over: 2.2, near: 3 }
  const LAYER_KEYS = Object.keys(LAYERS)
  /** 不算「画面内容」的层：铺满 / 遮挡 / 前景道具，不进安全区、不兜、不查排版 */
  const DECOR_LAYERS = new Set(['bg', 'over', 'near'])
  /** near 层默认虚多少（短边比例；元件 blur 0–1 乘它） */
  const NEAR_BLUR = 0.022

  // ── 聚焦跟拍（focus） ──────────────────────────────────────────

  /**
   * 三次贝塞尔缓动，和 AE 速度曲线 / CSS cubic-bezier 同一个口径：x 是时间、y 是进度。
   * 二分反解 x → t（24 次到 1e-7 的精度，一帧调几十次没压力）。
   */
  function bezier(x1, y1, x2, y2) {
    const cx = 3 * x1
    const bx = 3 * (x2 - x1) - cx
    const ax = 1 - cx - bx
    const cy = 3 * y1
    const by = 3 * (y2 - y1) - cy
    const ay = 1 - cy - by
    const X = (t) => ((ax * t + bx) * t + cx) * t
    const Y = (t) => ((ay * t + by) * t + cy) * t
    return (x) => {
      const v = clamp01(x)
      if (v <= 0 || v >= 1) return v
      let lo = 0
      let hi = 1
      for (let i = 0; i < 24; i += 1) {
        const mid = (lo + hi) / 2
        if (X(mid) < v) lo = mid
        else hi = mid
      }
      return Y((lo + hi) / 2)
    }
  }

  /**
   * 速度曲线。挑法：几条候选曲线放在 12 张画面上（0.8 秒 @15fps）逐张比进度。
   * - snap（默认）：第 1 张只走 8%（不跳）、峰速落在 14% 处、走到一半时已完成 85%、尾巴很长 ——
   *   就是教程说的「起步很快、收尾很慢」（AE 里把速度峰值往左拖）。
   * - open：第 1 张就走 41%，给「切点上带着速度进来」的那一下（开场那一推、推镜穿越进来的那半）。
   * - smooth：AE 默认缓入缓出那种（33/65），长距离慢摇用（MagnatesMedia 大桌面上的移动）。
   */
  const FOCUS_EASES = {
    snap: { name: '起步快收尾慢', fn: bezier(0.2, 0, 0.1, 1) },
    open: { name: '带着速度进来', fn: bezier(0.1, 0.5, 0.1, 1) },
    smooth: { name: '长缓移', fn: bezier(0.33, 0, 0.35, 1) },
    linear: { name: '匀速', fn: clamp01 },
    // 第五版：跳推（0.2 秒冲到位，重音上「怼」一下）、甩摇（慢起、中间极快、慢停，组和组之间甩过去）
    punch: { name: '跳推', fn: bezier(0.05, 0.9, 0.1, 1), dur: 0.22 },
    whip: { name: '甩摇', fn: bezier(0.8, 0, 0.2, 1), minDur: 0.5 }
  }
  const FOCUS_EASE_KEYS = Object.keys(FOCUS_EASES)

  /** 聚焦跟拍的默认值（教程里的关键帧值换算过来的，见文件头） */
  const FOCUS = {
    /** 一记移动多久 */
    dur: 0.85,
    /** 每一拍推近多少：100 → 110 → 120 */
    step: 0.1,
    maxZoom: 1.5,
    minZoom: 0.8,
    /** 把目标往画面中心拉多少（1 = 正中；不拉满是为了别的元件不被推出画） */
    center: 0.6,
    /** 两拍之间的慢推（每秒） */
    drift: 0.012,
    /** 每拍顺带转几度（左右交替） */
    tilt: 1,
    /** 进场时间差在这之内的元件当一个目标、一起框住 */
    merge: 0.35,
    /** 两拍至少隔多久 */
    minGap: 0.5,
    /** 开场那一推从多远推进来（第一拍的缩放 × 这个数） */
    openFrom: 0.88,
    /** 运动模糊快门（AE 的 180° = 0.5） */
    blur: 0.5,
    /**
     * 跟拍时层与层的视差打几折（摇 / 推分开算）。
     *
     * 五层的倍率（0.35 / 1 / 1.7 / 2.2 / 3；near 是贴着镜头的前景道具）里，前四层原来是给「几乎不动的慢推」定的：推 0.05 的时候前景多走那一点就是纵深。
     * 跟拍一摇就是大半个画面，前景照 1.7 倍走的话，同一组的大字和物件当场被扯开
     * （出图台第一版：画外那一组，物件摇到了中间，压在它上面的大字甩出了左边；
     * 打两折还是差了 0.17 个画面）。教程里也是这个分寸：Instagram 那条的 Null 是二维的、摇起来没有视差，
     * EarnEdits 的纵深主要出在 Z 向推的时候。所以摇只打一折（前景 1.07 倍），推打 3.5 折（前景 1.25 倍）。
     */
    depthPan: 0.1,
    depthZoom: 0.35
  }
  /** 跟拍时一层的有效倍率：摇用 pan、推用 zoom */
  const focusRates = (k) => ({ pan: 1 + (k - 1) * FOCUS.depthPan, zoom: 1 + (k - 1) * FOCUS.depthZoom })

  /**
   * 大画布（一镜几组，make_reel_scene 的 groups）：视差按**组的远近**算，不按层。
   *
   * 老口径的四层倍率（底 0.35 / 中景 1 / 前景 1.7）一摇就把同一组的字和物件扯开（字在前景、物件在中景），
   * 只好把摇镜的视差打一折（depthPan 0.1）—— 结果底跟着内容走了 93.5%，摇起来像一整张贴图在平移，没有纵深
   * （用户：「现在为什么连那种平移镜头的效果都没有了」）。
   *
   * 大画布里同一组的东西共用一个远近 z（组里字和物件一起走，扯不开），所以摇镜可以给足视差：
   * 底在远处（bgZ）、组和组之间差一点（z 0.9–1.1）、遮挡层的云最近。画的先后照旧按层（字压在物件上）。
   */
  const BOARD = {
    /** 底离得多远：镜头摇一个画面，底只走 0.55 个 */
    bgZ: 0.55,
    /** 遮挡层（云 / 纸片）多近 */
    overZ: 1.6,
    /** 前景道具（near）多近：贴着镜头，一摇就从前面掠过去 */
    nearZ: 2.4,
    /** 组的远近不写时轮着给（相邻两组前后错开一点，摇过去就看得出纵深） */
    zs: [1, 0.92, 1.08, 0.96, 1.05],
    /** 每组的取景（乘在「组占画面九成」上）：fit 整组装下 / tight 再推近一点（不切这一组的字）/ wide 往后让，留出四周的底 */
    views: { fit: 1, tight: 1.15, wide: 0.8 },
    /** 摇得远的那一记最多走多久（一记的倍数） */
    maxStretch: 2.1
  }
  /** 大画布的倍率：摇按 z 走足、推按 z 打 0.35 折 */
  const boardRates = (z) => ({ pan: z, zoom: 1 + (z - 1) * FOCUS.depthZoom })
  /** 这个元件这一镜用的倍率：大画布按 __z，老口径按层 */
  const ratesOf = (it, board) => (board ? boardRates(Number(it.__z) > 0 ? Number(it.__z) : 1) : focusRates(LAYERS[it.layer] || 1))
  /** 这个元件的视差倍率（数）：大画布 = __z，老口径 = 层倍率 */
  const rateNumOf = (it, board) => (board ? (Number(it.__z) > 0 ? Number(it.__z) : 1) : LAYERS[it.layer] || 1)
  /** 镜头运动模糊一张画面最多糊多长（画面长边的比例） */
  const CAM_BLUR_MAX = 0.05
  /** 自动排的时候算「重点」的元件；band / cloud 是陪衬，要跟它们就给 focus: true */
  const FOCUS_KINDS = new Set(['title', 'tiles', 'sticker', 'label', 'sign', 'counter', 'stamp', 'doc', 'map', 'bars', 'line', 'compare', 'icons', 'screen', 'phrase', 'checklist', 'symbol'])

  /**
   * 元件在画面里大概占多大（px：中心 + 宽高），给聚焦镜头算「目标在哪、推多近还框得住」。
   * 不求准（字宽按全角 1 个字号、半角 0.68 估），求的是推近以后别出血。默认位置和 COMPS 里画的一致。
   */
  function itemBox(it, W, H, img) {
    // 行内标记（==词== / ~~词~~）不占位置：按纯文本量
    const lines = it.kind === 'counter' ? [counterText(it)] : it.kind === 'stamp' ? [strOf(String(it.text || '').replace(/\|/g, ' '))].filter(Boolean) : plainLines(it.text)
    /**
     * 一行多宽（字号的倍数）：有量字画布（挂载时 / 工具层排版检查）按画的那个字体真量，没有按全角 1、半角 0.68 估。
     * 大字 / 数字按自己的字型，其余按标签卡那套粗黑体。
     */
    const face = TITLE_FACES[it.face] || TITLE_FACES.block
    const em = (line) =>
      it.kind === 'title' || it.kind === 'counter' ? emWidth(line, face.family, face.weight || '900') : emWidth(line, LABEL_FAMILY, '900')
    const widest = lines.reduce((m, l) => Math.max(m, em(l)), 0)
    const at = (v, def) => (v === undefined || v === null || !Number.isFinite(Number(v)) ? def : Number(v))
    let x = W * at(it.x, 0.5)
    let y = H * 0.5
    let w = W * 0.4
    let h = H * 0.1
    if (it.kind === 'mark') {
      const b = markGeom(it, W, H)
      return { x: b.x, y: b.y, w: Math.max(1, b.w * 1.25), h: Math.max(1, b.h * 1.4) }
    }
    if (it.kind === 'arrow') {
      const pts = arrowCurve(it, W, H)
      const xs = pts.map((p) => p[0])
      const ys = pts.map((p) => p[1])
      const x0 = Math.min(...xs)
      const x1 = Math.max(...xs)
      const y0 = Math.min(...ys)
      const y1 = Math.max(...ys)
      return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) }
    }
    if (it.kind === 'rain') return { x: W / 2, y: H / 2, w: W, h: H }
    // 第六版：动态排版的元件（和 draw 同一套版面函数）
    if (it.kind === 'phrase') {
      const L = phraseLayout(it, W, H)
      return { x: L.cx, y: L.cy, w: L.w, h: L.h }
    }
    if (it.kind === 'shape') {
      const st = shapeState(it, W, H, 99, LOOKS.kinetic)
      const s0 = it.morph ? shapeState(it, W, H, 0, LOOKS.kinetic) : st
      return { x: W * at(it.x, 0.5), y: H * at(it.y, 0.5), w: Math.max(1, st.w, s0.w), h: Math.max(1, st.h, s0.h) }
    }
    if (it.kind === 'checklist') {
      const L = checklistLayout(it, W, H)
      return { x: W * at(it.x, 0.5), y: H * at(it.y, 0.45), w: Math.max(1, L.w), h: Math.max(1, L.h) }
    }
    if (it.kind === 'symbol') {
      const b = symbolBox(it, W, H)
      return { x: b.x, y: b.y, w: Math.max(1, b.w), h: Math.max(1, b.h) }
    }
    if (it.kind === 'screen') {
      const g = screenGeom(it, W, H)
      return { x: g.cx, y: g.cy, w: Math.max(1, g.bw * (g.key === 'laptop' ? 1.16 : 1)), h: Math.max(1, g.totalH) }
    }
    if (CHART_KINDS.has(it.kind)) return chartBox(it, W, H)
    if (it.kind === 'map') return mapBox(it, W, H)
    if (it.kind === 'doc') {
      const L = docLayout(it, W, H, null, it.__aspect)
      return { x: W * at(it.x, 0.5), y: H * at(it.y, 0.45), w: L.w, h: L.h }
    }
    if (it.kind === 'icons') {
      const L = iconsLayout(it, W, H)
      return { x: W * at(it.x, 0.5), y: H * at(it.y, 0.5), w: Math.max(1, L.w), h: Math.max(1, L.h) }
    }
    if (it.kind === 'ui') {
      const L = uiLayout(it, W, H)
      return { x: W * at(it.x, 0.5), y: H * at(it.y, 0.45), w: Math.max(1, L.w), h: Math.max(1, L.h) }
    }
    if (it.kind === 'stamp') {
      const size = Math.min(H * (it.size || 0.06), (W * 0.8) / Math.max(0.01, widest + 1.1))
      return { x, y: H * at(it.y, 0.3), w: Math.max(1, (widest + 1.1) * size), h: size * 1.7 }
    }
    if (it.kind === 'badge') {
      const size = H * (it.size || 0.04)
      return { x, y: H * at(it.y, 0.3), w: Math.max(1, (em(badgeText(it)) + 1.2) * size), h: size * 1.75 }
    }
    if (it.kind === 'title' || it.kind === 'counter') {
      // 和 draw 同一个口径：描边、立体厚度往外占的也算进宽里（字号会先被收到装得下 0.84 个画面宽）
      const m = titleMetrics(it, lines.join(''))
      const want = H * (it.size || (it.kind === 'counter' ? 0.1 : 0.085))
      // 实心底块的字：块往四周多出去的那一圈也算进外框（取景、安全区按它算）
      const extra = m.outer + m.depth + m.pad * 2
      const size = Math.min(want, (W * 0.84) / Math.max(0.01, widest + extra))
      w = Math.min(W * 0.84, (widest + extra) * size)
      h = Math.max(1, lines.length) * size * (it.lead || 1.02) + size * (m.outer + m.depth + m.pad)
      y = H * at(it.y, 0.2)
      if (it.align === 'left') x += w / 2
      else if (it.align === 'right') x -= w / 2
    } else if (it.kind === 'tiles') {
      const n = Math.max(1, [...String(it.text || '')].length)
      const size = Math.min(H * (it.size || 0.07), (W * 0.84) / (n * 1.39))
      w = n * size * 1.39
      h = size * 1.26
      y = H * at(it.y, 0.42)
    } else if (it.kind === 'sign') {
      const size = H * (it.size || 0.045)
      w = Math.max(size * 0.55, emWidth(String(it.text || ''), SIGN_FAMILY, 'italic 600') * size)
      h = size * 1.4
      y = H * at(it.y, 0.52)
    } else if (it.kind === 'sticker') {
      const s = stickerSize(it, W, H, img)
      // 照片卡外面一圈白边 + 卷角投影也算进外框（镜头取景按它留边，不然白边贴着画框）
      const k = it.frame === 'print' ? 1.09 : 1
      w = s.w * k
      h = (it.h ? H * at(it.h, 0.3) : s.h) * k
      y = H * at(it.y, 0.45)
    } else if (it.kind === 'label') {
      w = labelW(it, W, H)
      // 卡片的白边往外多出去 2.2% 卡宽（draw 口径）
      w += w * 0.044
      const size = H * (it.size || 0.05)
      h = Math.max(size * 2.2, Math.max(1, lines.length) * size * 1.25 + size * 0.9)
      y = H * at(it.y, 0.35)
    } else if (it.kind === 'band') {
      w = bandW(it, W, H)
      h = H * (it.size || 0.055)
      // 衬条的 x 是左边沿（align:"center" 时是中心）
      x = it.align === 'center' ? W * at(it.x, 0.5) : W * at(it.x, 0.14) + w / 2
      y = H * at(it.y, 0.74)
    } else if (it.kind === 'cloud') {
      w = W * (it.w || 0.7)
      h = w * 0.35
      y = H * at(it.y, 0.86)
    }
    return { x, y, w: Math.max(1, w), h: Math.max(1, h) }
  }

  /**
   * 安全区（画面高的比例）：画面内容（字、物件、标签卡）待在 [top, bottom] 里。
   * bottom 是字幕带的上沿往上一点：make_reel_scene 按时间线上的字幕算好传进来，还没字幕就按默认字幕位置留 ——
   * 用户原话「动画中的元素没有考虑到字幕的位置，现在字幕遮住了动画的内容」。不传 = 整个画面（老场景照旧）。
   */
  function safeOf(spec) {
    const s = spec && typeof spec === 'object' ? spec : {}
    const top = s.top !== undefined && Number.isFinite(Number(s.top)) ? clamp(Number(s.top), 0, 0.4) : 0
    const bottom = s.bottom !== undefined && Number.isFinite(Number(s.bottom)) ? clamp(Number(s.bottom), Math.max(top + 0.3, 0.5), 1) : 1
    return { top, bottom, on: bottom < 0.999 || top > 0.001 }
  }

  /** 画面内容类元件：要待在安全区里（底、前景云是铺满 / 遮挡用的，不管） */
  const SAFE_KINDS = new Set(['title', 'tiles', 'sign', 'sticker', 'label', 'band', 'phrase', 'checklist', 'ui'])
  /** 字类元件：宽过画面要缩、不许被画框切掉半截（物件大一点、被镜头推得出画是可以的，字不行） */
  const TEXT_KINDS = new Set(['title', 'tiles', 'sign', 'label', 'band', 'counter', 'badge', 'stamp', 'phrase'])
  /** 屏幕上再兜一次（guardItem）的元件：画面内容 + 数据类。新闻卡、地图不兜 —— 镜头要推进去看划线 / 看航线，兜了会和推镜打架 */
  const GUARD_KINDS = new Set([...SAFE_KINDS, 'counter', 'badge', 'stamp', 'bars', 'line', 'compare', 'icons', 'symbol'])
  /** 摆的时候先挪进安全区的元件（keepInSafe）：兜的那些 + 新闻卡、地图 */
  const PLACE_KINDS = new Set([...GUARD_KINDS, 'doc', 'map', 'screen'])

  /**
   * 摆的时候先挪一次：摆在画面里的（不是放在画外等镜头摇过去的）元件，下沿压进字幕带就往上挪、上沿出了顶就往下挪。
   * 镜头推近还会把东西往外推 —— 那一层在 drawShot 里按屏幕上的位置再兜一次（guardOf）。safe:false 的元件不管。
   */
  function keepInSafe(it, W, H, safe, notes, at) {
    if (!safe.on || !PLACE_KINDS.has(it.kind) || DECOR_LAYERS.has(it.layer) || it.safe === false) return
    const x = it.x === undefined ? 0.5 : Number(it.x)
    if (!(x > -0.05 && x < 1.05)) return
    if (it.y !== undefined && !(Number(it.y) > -0.05 && Number(it.y) < 1.05)) return
    const box = itemBox(it, W, H)
    const top = box.y - box.h / 2
    const bottom = box.y + box.h / 2
    const lo = safe.top * H
    const hi = safe.bottom * H
    let dy = 0
    if (bottom > hi) dy = hi - bottom
    // 太高的元件以上沿为准（装不下的那截交给 drawShot 等比缩）
    if (top + dy < lo) dy = lo - top
    if (Math.abs(dy) < 0.5) return
    const from = Math.round((box.y / H) * 1000) / 1000
    it.y = Math.round(((box.y + dy) / H) * 1000) / 1000
    notes.push(`${at}：y=${from} ${dy < 0 ? '压进字幕带了，往上挪' : '出了画面顶，往下挪'}到 ${it.y}`)
  }

  /**
   * 聚焦跟拍的镜头表：这一镜的 cam + 元件 → 「起点 + 一串叠上去的动作」。纯函数，离线自检直接调。
   *
   * 自动排（不给 beats 时）照教程的做法：
   * - 重点元件（title / tiles / sticker / label / sign，或 focus: true）按进场先后排队，
   *   进场时间挨着（0.35 秒内）的当一个目标、一起框住；
   * - 目标进场的那一刻镜头出发（元件在镜头落点那里进场），一记 0.85 秒、snap 曲线；
   * - 推近一档一档来（第一拍 ×1.04，之后每拍 ×1.1，最多 1.5），但推到目标出血之前就停
   *   （宽不过画面 80%、高不过 62%，这一层自己的视差放大也算进去）；
   * - 目标往画面中心拉 60%（全拉的话别的元件会被推出画），每拍顺带转 1 度左右、左右交替；
   * - 只有一个目标、镜头又够长（≥2.4 秒）时，过半再往里推一档、拉得更正 —— 推、停、再推；
   * - 开场那一推：从第一拍的 0.88 倍带着速度推进来。甩镜 / 推镜穿越进来的镜头不要（它们自己会动）；
   * - 每一拍落稳时，画面上已经有的字要么整个留下、要么整个出去，不留半截挂在画面边上（少走 / 多走一点，见 wholeText）。
   *
   * 镜头状态 = { lx, ly 看向哪（中景层的像素偏移）, s 缩放, r 转角 }。各层按视差倍率 k 用：
   * 看向的偏移 ×k、缩放 1+(s−1)×k、转角不乘（摄像机的滚转是整体的）。
   */
  function focusPlan(camSpec, items, d, trans, W, H, seed, idx, notes, at, safeSpec, opts) {
    const cs = camSpec || {}
    const safe = safeSpec || { top: 0, bottom: 1, on: false }
    /** 大画布（元件带 group）：一组一个目标、视差按组的远近；gmeta = 镜头上的 groups（每组的取景 / 时间 / 曲线） */
    const board = Boolean(opts && opts.board)
    const gmeta = opts && Array.isArray(opts.groups) ? opts.groups : []
    const num = (v, def, lo, hi) => {
      const n = Number(v)
      return v === undefined || v === null || v === '' || !Number.isFinite(n) ? def : clamp(n, lo, hi)
    }
    const step = num(cs.step, FOCUS.step, 0, 0.4)
    const centerAmt = num(cs.center, FOCUS.center, 0, 1)
    const dur0 = num(cs.dur, FOCUS.dur, 0.2, 3)
    const tilt = num(cs.tilt, FOCUS.tilt, 0, 12)
    const maxZoom = num(cs.maxZoom, FOCUS.maxZoom, 1, 3)
    const cx = W / 2
    const cy = H / 2
    const inFrame = (tg) => tg.x >= 0 && tg.x <= W && tg.y >= 0 && tg.y <= H
    /**
     * 目标 + 缩放 + 转角 → 镜头要到的状态：目标整体落在「本来的位置往中心拉 cAmt」那里
     * （画外的目标至少拉 85% —— 镜头专门摇过去找它，就该把它放到正中附近）。
     *
     * 一个目标可能是一组元件，而且不在同一层（物件在中景、压在上面的大字在前景）。
     * 各层摇的倍率不一样，没有一个「看向哪」能让每一个都正好落位，所以按最小二乘取折中：
     * 每个元件想落在「组的落点 + 它在组里本来的相对位置」，解一个让大家偏得最少的看向。
     *   画的时候：屏幕 = 中心 + R(r)·z_i·(p_i − 中心 − k_i·看向)
     *   → k_i·看向 = p_i − 中心 − R(−r)·(想落的位置 − 中心)/z_i =: q_i，看向 = Σ k_i q_i / Σ k_i²
     */
    /**
     * 有字幕带时，重点往「字幕带上面那一块」的中间拉，而不是整个画面的正中 —— 不然推近以后下半截压进字幕。
     * （cy 还是画面中心：那是镜头变换绕着转的点，只有「往哪拉」换成安全区的中间。）
     */
    const ty = safe.on ? (H * (safe.top + safe.bottom)) / 2 : cy
    const yHi = safe.on ? Math.min(H * 0.82, H * safe.bottom - H * 0.06) : H * 0.82
    const frameOf = (tg, z, cAmt, r) => {
      const amt = inFrame(tg) ? cAmt : Math.max(cAmt, 0.85)
      const gx = lerp(clamp(tg.x, W * 0.18, W * 0.82), cx, amt)
      const gy = lerp(clamp(tg.y, H * 0.18, Math.max(H * 0.18, yHi)), ty, amt)
      const a = (-r * Math.PI) / 180
      const members = tg.members && tg.members.length ? tg.members : [{ x: tg.x, y: tg.y, layer: tg.layer }]
      let nx = 0
      let ny = 0
      let den = 0
      for (const m of members) {
        const rates = m.rates || focusRates(LAYERS[m.layer] || 1)
        const zi = Math.max(0.3, 1 + (z - 1) * rates.zoom)
        const vx = gx + (m.x - tg.x) * zi - cx
        const vy = gy + (m.y - tg.y) * zi - cy
        const qx = m.x - cx - (vx * Math.cos(a) - vy * Math.sin(a)) / zi
        const qy = m.y - cy - (vx * Math.sin(a) + vy * Math.cos(a)) / zi
        nx += rates.pan * qx
        ny += rates.pan * qy
        den += rates.pan * rates.pan
      }
      return { lx: nx / den, ly: ny / den, s: z, r }
    }
    /** 推多近还框得住（视差要算进去：前景层镜头推 1.1，它自己放大 1.125） */
    const fitZoom = (tg) => {
      if (!(tg.w > 1 && tg.h > 1)) return maxZoom
      const members = tg.members && tg.members.length ? tg.members : [{ layer: tg.layer }]
      const kz = Math.max(...members.map((m) => (m.rates || focusRates(LAYERS[m.layer] || 1)).zoom))
      // 高度只按安全区（字幕带上面那一块）算：推到撑满整个画面高，下半截就进字幕了
      const availH = safe.on ? Math.min(H * 0.62, H * (safe.bottom - safe.top) * 0.82) : H * 0.62
      const sFit = Math.min((W * 0.8) / tg.w, availH / tg.h)
      return 1 + (sFit - 1) / kz
    }
    /**
     * 大画布一组的取景：组是按「一个画面」摆好、按真宽量好字的，所以 fit = 组的外框占画面（有字幕带就是字幕带上面那一块）的九成 ——
     * 摆满一格的组差不多就是原大，字就是排版时量好的那么大（以前按单个物件的口径「推到占八成宽 / 六成高」再乘 0.94，摆满一格的组被拉远到 0.86 倍，字跟着缩一圈）。
     * tight 再近一点、wide 往后让（BOARD.views），推近由 wholeZoom 封顶。
     */
    const boardZoom = (tg, view) => {
      if (!(tg.w > 1 && tg.h > 1)) return maxZoom
      const members = tg.members && tg.members.length ? tg.members : [{ layer: tg.layer }]
      const kz = Math.max(...members.map((m) => (m.rates || focusRates(LAYERS[m.layer] || 1)).zoom))
      const availH = H * (safe.on ? safe.bottom - safe.top : 1)
      const s = Math.min((W * 0.9) / tg.w, (availH * 0.9) / tg.h) * (BOARD.views[view] || 1)
      return 1 + (s - 1) / kz
    }
    /**
     * 大画布「推近」（view:tight / 推、停、再推）最多推到这一组刚好整个装进画面（有字幕带就装进字幕带上面那一块），四周留 2.5%：
     * 组大、推不了那么近就少推 —— 不能为了推近把这一组自己的字切掉。
     */
    const wholeZoom = (tg) => {
      if (!(tg.w > 1 && tg.h > 1)) return maxZoom
      const members = tg.members && tg.members.length ? tg.members : [{ layer: tg.layer }]
      const kz = Math.max(...members.map((m) => (m.rates || focusRates(LAYERS[m.layer] || 1)).zoom))
      const availH = H * (safe.on ? safe.bottom - safe.top : 1) * 0.95
      const s = Math.min((W * 0.95) / tg.w, availH / tg.h)
      return 1 + (s - 1) / kz
    }
    const tiltAt = (j) => (j % 2 === 0 ? 1 : -1) * tilt * (0.6 + 0.4 * rnd(seed, idx * 13 + j, 31))

    // ① 目标：给了 beats 按 beats，没给按元件进场先后自动排
    const targets = []
    if (Array.isArray(cs.beats)) {
      cs.beats.forEach((raw, j) => {
        const b = raw || {}
        let tg = null
        if (typeof b.to === 'number' || (typeof b.to === 'string' && /^\d+$/.test(b.to))) {
          const it = items[Number(b.to)]
          if (it) {
            const box = itemBox(it, W, H)
            tg = Object.assign(box, { layer: it.layer, label: `${it.kind}#${Number(b.to)}`, members: [{ x: box.x, y: box.y, layer: it.layer, rates: ratesOf(it, board) }] })
          }
          else notes.push(`${at}第 ${j + 1} 拍：to=${b.to} 没有这个元件（元件从 0 数，这一镜有 ${items.length} 个），镜头对着画面中心`)
        } else if (b.to && typeof b.to === 'object') {
          const layer = LAYERS[b.to.layer] ? b.to.layer : 'mid'
          const px = W * num(b.to.x, 0.5, -6, 7)
          const py = H * num(b.to.y, 0.5, -6, 7)
          tg = { x: px, y: py, w: 0, h: 0, layer, label: '点', members: [{ x: px, y: py, layer, rates: board ? boardRates(1) : focusRates(LAYERS[layer] || 1) }] }
        }
        if (!tg) tg = { x: cx, y: cy, w: 0, h: 0, layer: 'mid', label: '画面' }
        if (b.ease !== undefined && !FOCUS_EASES[b.ease]) notes.push(`${at}第 ${j + 1} 拍：没有曲线「${b.ease}」，用了默认（有：${FOCUS_EASE_KEYS.join(' / ')}）`)
        targets.push({
          tg,
          at: num(b.at, NaN, 0, d),
          zoom: num(b.zoom, NaN, 0.5, 3),
          dur: num(b.dur, dur0, 0.15, 4),
          durSet: b.dur !== undefined || cs.dur !== undefined,
          center: num(b.center, centerAmt, 0, 1),
          rot: num(b.rot, NaN, -30, 30),
          ease: FOCUS_EASES[b.ease] ? b.ease : ''
        })
      })
    } else if (board) {
      /**
       * 大画布：一组一个目标 —— 组里所有东西（后进场的标签也算）的外框，镜头落一次就把整组框住，不再一个个追着推。
       * 组在画布上摆在不同的地方，镜头按每组进场的时间（旁白讲到它）摇过去；取景按组的 view（fit / tight / wide）。
       */
      const byGroup = new Map()
      items.forEach((it, i) => {
        if (!Number.isInteger(it.group) || DECOR_LAYERS.has(it.layer) || it.kind === 'cloud' || it.kind === 'rain') return
        let g = byGroup.get(it.group)
        if (!g) {
          g = { g: it.group, members: [], at: Infinity }
          byGroup.set(it.group, g)
        }
        g.members.push({ i, it, box: itemBox(it, W, H) })
        if (it.focus !== false) g.at = Math.min(g.at, Number(it.delay) || 0)
      })
      const list = [...byGroup.values()]
      for (const g of list) if (!Number.isFinite(g.at)) g.at = Math.min(...g.members.map((c) => Number(c.it.delay) || 0))
      list.sort((a, b) => a.at - b.at || a.g - b.g)
      for (const g of list) {
        const m = g.members
        const x0 = Math.min(...m.map((c) => c.box.x - c.box.w / 2))
        const x1 = Math.max(...m.map((c) => c.box.x + c.box.w / 2))
        const y0 = Math.min(...m.map((c) => c.box.y - c.box.h / 2))
        const y1 = Math.max(...m.map((c) => c.box.y + c.box.h / 2))
        const meta = gmeta[g.g] && typeof gmeta[g.g] === 'object' ? gmeta[g.g] : {}
        targets.push({
          tg: {
            x: (x0 + x1) / 2,
            y: (y0 + y1) / 2,
            w: x1 - x0,
            h: y1 - y0,
            layer: m[0].it.layer,
            members: m.map((c) => ({ x: c.box.x, y: c.box.y, layer: c.it.layer, rates: ratesOf(c.it, true) })),
            label: `第 ${g.g + 1} 组`,
            items: m.map((c) => c.it),
            group: g.g
          },
          at: Number.isFinite(Number(meta.at)) && meta.at !== null && meta.at !== '' ? clamp(Number(meta.at), 0, d) : g.at,
          zoom: num(meta.zoom, NaN, 0.5, 3),
          dur: num(meta.dur, dur0, 0.15, 4),
          durSet: meta.dur !== undefined || cs.dur !== undefined,
          center: num(meta.center, 1, 0, 1),
          rot: num(meta.rot, NaN, -30, 30),
          ease: FOCUS_EASES[meta.ease] ? meta.ease : '',
          board: true,
          view: BOARD.views[meta.view] ? meta.view : 'fit'
        })
      }
      // 推、停、再推：一组要停很久（≥ 2.8 秒）时，过半再往里推一档（推不动 / 会切字就不推，见下面）
      const again = []
      targets.forEach((t0, k) => {
        const until = k + 1 < targets.length ? targets[k + 1].at : d
        if (until - t0.at >= 2.8) again.push(Object.assign({}, t0, { at: t0.at + Math.max(1.2, (until - t0.at) * 0.5), zoom: NaN, durSet: true, again: true }))
      })
      targets.push(...again)
      targets.sort((a, b) => a.at - b.at)
    } else {
      const cands = []
      items.forEach((it, i) => {
        if (it.focus === false) return
        if (!(it.focus || FOCUS_KINDS.has(it.kind))) return
        const own = it.focus && typeof it.focus === 'object' ? it.focus : {}
        cands.push({ i, it, own, at: Number(it.delay) || 0, box: itemBox(it, W, H) })
      })
      cands.sort((a, b) => a.at - b.at || a.i - b.i)
      const groups = []
      for (const c of cands) {
        const g = groups[groups.length - 1]
        if (g && c.at - g.at <= FOCUS.merge) g.members.push(c)
        else groups.push({ at: c.at, members: [c] })
      }
      const maxBeats = Math.max(1, Math.floor(d / 0.75))
      if (groups.length > maxBeats) {
        notes.push(`${at}：${groups.length} 个重点在 ${d} 秒里跟不过来，镜头只跟前 ${maxBeats} 个（其余的照样在画面里，只是不专门推过去）`)
      }
      for (const g of groups.slice(0, maxBeats)) {
        const m = g.members
        const x0 = Math.min(...m.map((c) => c.box.x - c.box.w / 2))
        const x1 = Math.max(...m.map((c) => c.box.x + c.box.w / 2))
        const y0 = Math.min(...m.map((c) => c.box.y - c.box.h / 2))
        const y1 = Math.max(...m.map((c) => c.box.y + c.box.h / 2))
        const own = m[0].own
        targets.push({
          tg: {
            x: (x0 + x1) / 2,
            y: (y0 + y1) / 2,
            w: x1 - x0,
            h: y1 - y0,
            layer: m[0].it.layer,
            members: m.map((c) => ({ x: c.box.x, y: c.box.y, layer: c.it.layer })),
            label: m.map((c) => `${c.it.kind}#${c.i}`).join('+'),
            // 组里的元件本身：落稳时「目标框不框得住」「旁边的字有没有被切掉半截」要按它们量
            items: m.map((c) => c.it)
          },
          at: g.at,
          zoom: num(own.zoom, NaN, 0.5, 3),
          dur: num(own.dur, dur0, 0.15, 4),
          durSet: own.dur !== undefined || cs.dur !== undefined,
          center: num(own.center, centerAmt, 0, 1),
          rot: num(own.rot, NaN, -30, 30),
          ease: FOCUS_EASES[own.ease] ? own.ease : ''
        })
      }
      /**
       * 新闻 / 文档卡上划了重点（==…== 或截图上的 region）：荧光笔划过的那一刻，镜头再往那一句推一记、拉到正中 ——
       * 「截下来的新闻做成纸卡，镜头推近，荧光笔划过关键句」。卡片转着的那一点角度不算（取景本来就是估的）。
       */
      items.forEach((it, i) => {
        if (it.kind !== 'doc' || it.focus === false || !Number.isFinite(it.markAt)) return
        const L = docLayout(it, W, H, null, it.__aspect)
        if (!L.hl) return
        const box = itemBox(it, W, H)
        /**
         * 横向对着卡片中间、纵向对着划线的那一行，宽度按卡片的八成五算（推多近就按它）：
         * 实测对着那半句的中间推，卡片被推出去一大截，标题只剩半截字挂在边上。
         */
        const hx = box.x
        const hy = box.y + L.hl.y
        targets.push({
          tg: { x: hx, y: hy, w: L.w * 0.85, h: Math.max(L.hl.h * 2.2, H * 0.06), layer: it.layer, members: [{ x: hx, y: hy, layer: it.layer }], label: `doc#${i}·划重点`, items: [] },
          at: Math.max(0, it.markAt - 0.1),
          zoom: NaN,
          dur: dur0,
          durSet: false,
          center: 0.85,
          rot: NaN,
          ease: '',
          // 划重点这一下要推得明显（一档 10% 看不出来是在推近那一句）：至少 1.3 倍，推到那一句快占满画面宽为止
          strong: true
        })
      })
      targets.sort((a, b) => a.at - b.at)
      // 推、停、再推：只有一个重点的长镜头，过半再往里推一档、拉得更正
      if (targets.length === 1 && d >= 2.4) {
        const t0 = targets[0]
        targets.push({ tg: t0.tg, at: Math.max(1.1, d * 0.5), zoom: NaN, dur: dur0, durSet: true, center: Math.min(1, t0.center + 0.25), rot: NaN, ease: '', again: true })
      }
    }

    /**
     * 落稳那一刻不许把字切掉半截。镜头冲着下面的物件推近，上面的大字被推出去一截、半个字留在画面顶上 ——
     * 和用户截图里「加油站排长队」两边出血是一回事。这一拍按原计划走完时，已经在画面上的字
     * （标题 / 方块字 / 签名 / 标签卡 / 衬条，下一拍之前进场的都算）要么整个在画面里、要么整个出去；
     * 不行就按「这一拍走多少」u（1 = 原计划）找离原计划最近的那个：少走一点让字留下，或者多走一点（最多 1.4 倍）让它整个出去，
     * 目标本身照样要框得住。走不到三成就干脆不推（只剩一点点挪动，看着像镜头没拿稳）；怎么都不行就照原计划走、在引擎提醒里说。
     * 手写的 beats 不管（按给的来）。
     */
    const manual = Array.isArray(cs.beats)
    /** 镜头状态 c 下元件 it 在屏幕上的外框（和 drawShot 里 layerTf + apply 同一个公式；grow、慢推不算） */
    const boxOn = (c, it) => {
      const b = itemBox(it, W, H)
      const k = ratesOf(it, board)
      const sK = Math.max(0.3, 1 + (c.s - 1) * k.zoom)
      const a = (c.r * Math.PI) / 180
      const ca = Math.cos(a)
      const sa = Math.sin(a)
      let x0 = Infinity
      let x1 = -Infinity
      let y0 = Infinity
      let y1 = -Infinity
      for (const [px, py] of [
        [b.x - b.w / 2, b.y - b.h / 2],
        [b.x + b.w / 2, b.y - b.h / 2],
        [b.x - b.w / 2, b.y + b.h / 2],
        [b.x + b.w / 2, b.y + b.h / 2]
      ]) {
        const vx = px - cx - c.lx * k.pan
        const vy = py - cy - c.ly * k.pan
        const sx = cx + sK * (vx * ca - vy * sa)
        const sy = cy + sK * (vx * sa + vy * ca)
        x0 = Math.min(x0, sx)
        x1 = Math.max(x1, sx)
        y0 = Math.min(y0, sy)
        y1 = Math.max(y1, sy)
      }
      return { x0, x1, y0, y1 }
    }
    /** 外框有几成落在画面里（inset：画面四周往里缩多少像素再算） */
    const visOf = (b, inset) => {
      const bw = b.x1 - b.x0
      const bh = b.y1 - b.y0
      if (!(bw > 1 && bh > 1)) return 1
      const ix = Math.max(0, Math.min(b.x1, W - inset) - Math.max(b.x0, inset))
      const iy = Math.max(0, Math.min(b.y1, H - inset) - Math.max(b.y0, inset))
      return (ix * iy) / (bw * bh)
    }
    const lnS = (s) => Math.log(Math.max(0.05, s))
    const goalAt = (a, b, u) => ({
      lx: a.lx + (b.lx - a.lx) * u,
      ly: a.ly + (b.ly - a.ly) * u,
      s: Math.exp(lnS(a.s) + (lnS(b.s) - lnS(a.s)) * u),
      r: a.r + (b.r - a.r) * u
    })
    const U_TRY = [1, 0.9, 1.1, 0.8, 1.2, 0.7, 1.3, 0.6, 1.4, 0.5, 0.4, 0.3, 0.2, 0.1, 0]
    /** 外框有几成落在「画面减去四周的边」里：上边按安全区的顶（字不该顶到画面最上沿），其余三边按 inset */
    const visIn = (b, inset, top) => {
      const bw = b.x1 - b.x0
      const bh = b.y1 - b.y0
      if (!(bw > 1 && bh > 1)) return 1
      const ix = Math.max(0, Math.min(b.x1, W - inset) - Math.max(b.x0, inset))
      const iy = Math.max(0, Math.min(b.y1, H - inset) - Math.max(b.y0, top))
      return (ix * iy) / (bw * bh)
    }
    const driftV = num(cs.drift, FOCUS.drift, -0.08, 0.08)
    /**
     * tLand / tEnd：这一拍落稳的时刻、到下一拍出发（或镜尾）的时刻。两个时刻都要「整个在 / 整个出去」——
     * 落稳以后镜头还在慢推（drift，每秒 1.2%），实测落稳时刚好装下的大字，到镜尾已经被推出去小半个字（「美国国债」顶在画面上沿）。
     * 边留 2%（取景外框是估的，描边 / 厚度 / 斜体比估的多出去一点）；上边至少到安全区的顶。
     */
    const wholeText = (prev, goal, tg, watch, tLand, tEnd) => {
      const inset = Math.min(W, H) * 0.02
      const top = Math.max(inset, safe.on ? safe.top * H : 0)
      const at = (c, t) => Object.assign({}, c, { s: c.s * Math.max(0.5, 1 + driftV * Math.max(0, t)) })
      const whole = (c, it) => {
        for (const cc of [at(c, tLand), at(c, tEnd)]) {
          const b = boxOn(cc, it)
          if (!(visIn(b, inset, top) >= 0.999 || visOf(b, 0) <= 0.02)) return false
        }
        return true
      }
      const cut = watch.filter((it) => !whole(goal, it))
      if (!cut.length) return { goal, u: 1, cut }
      const own = tg.items || []
      const tgVis = (c) => (own.length ? Math.min(...own.map((it) => visOf(boxOn(c, it), 0))) : 1)
      const need = Math.min(0.98, tgVis(goal)) - 1e-6
      for (const u of U_TRY) {
        if (u === 1) continue
        const c = goalAt(prev, goal, u)
        if (c.s > maxZoom + 1e-9 || c.s < FOCUS.minZoom - 1e-9) continue
        if (tgVis(c) >= need && watch.every((it) => whole(c, it))) return { goal: c, u, cut }
      }
      /**
       * 怎么挪都顾不全：挑切掉的字最少的那一种（一样多就挑离原计划近的）。
       * 以前是照原计划走 —— 实测时间线配方那一镜，镜头推向第二行，第一行整行挂在画面顶上被切掉一半。
       */
      let best = { goal, u: 1, n: cut.length }
      for (const u of U_TRY) {
        if (u === 1) continue
        const c = goalAt(prev, goal, u)
        if (c.s > maxZoom + 1e-9 || c.s < FOCUS.minZoom - 1e-9) continue
        const n = watch.filter((it) => !whole(c, it)).length
        if (n < best.n || (n === best.n && Math.abs(1 - u) < Math.abs(1 - best.u))) best = { goal: c, u, n }
      }
      return { goal: best.goal, u: best.u, cut, failed: true, left: best.n }
    }
    const textName = (it) => `${it.kind}「${(it.kind === 'counter' ? counterText(it) : it.kind === 'badge' ? badgeText(it) : plainLines(it.text).join('')).slice(0, 8)}」`

    // ② 每一拍的时间、缩放、转角
    // 甩镜 / 推镜穿越 / 物件推进来的镜头自己会动，不再加开场那一推
    const opening = cs.open !== false && trans !== 'whip' && trans !== 'push' && trans !== 'zoomin' && !(TRANS[trans] && TRANS[trans].own)
    const beats = []
    let prevZoom = 1
    let lastAt = -Infinity
    targets.forEach((tgt, ti) => {
      const j = beats.length
      let atSec = Number.isFinite(tgt.at) ? tgt.at : j === 0 ? 0 : lastAt + Math.max(FOCUS.minGap, dur0)
      if (j === 0 && atSec <= FOCUS.merge) atSec = 0
      atSec = Math.max(atSec, lastAt + FOCUS.minGap)
      if (atSec > d - 0.3) {
        notes.push(`${at}：「${tgt.tg.label}」${atSec.toFixed(2)} 秒才轮到，离镜尾不到 0.3 秒，镜头不专门推过去`)
        return
      }
      /**
       * 大画布：落稳以后的慢推（drift）是从镜头起点一直累积的（focusAt：s × (1 + drift·t)）—— 一镜几组、十来秒下来能多推一成。
       * 所以这一组要的取景按「落稳那一刻」算（目标缩放除掉那一刻的慢推），推近的封顶再给「落稳到下一拍出发」那段慢推留出余量。
       */
      const landT = atSec + dur0
      const nextAt0 = ti + 1 < targets.length && Number.isFinite(targets[ti + 1].at) ? targets[ti + 1].at : d
      const driftAt = (t) => Math.max(0.5, 1 + driftV * Math.max(0, t))
      const holdK = tgt.board ? Math.max(1, driftAt(Math.min(d, nextAt0)) / driftAt(landT)) : 1
      /**
       * 推多近：老口径一拍推近一档（1.04 → 1.14 → …，推到出血之前就停）；
       * 大画布每组按自己的大小定（整组装下 × view），「再推一档」在这一组的基础上推近 8%。
       */
      const auto = tgt.board
        ? tgt.again
          ? prevZoom * (1 + step * 0.8)
          : Math.min(boardZoom(tgt.tg, tgt.view || 'fit'), wholeZoom(tgt.tg) / holdK)
        : j === 0
          ? 1 + step * 0.4
          : tgt.strong
            ? Math.max(prevZoom * (1 + step * 3), 1.3)
            : prevZoom * (1 + step * (tgt.again ? 0.9 : 1))
      const z = Number.isFinite(tgt.zoom)
        ? tgt.zoom
        : clamp(Math.min(maxZoom, auto, tgt.board ? (tgt.again ? wholeZoom(tgt.tg) / holdK : Infinity) : fitZoom(tgt.tg)), FOCUS.minZoom, 3)
      // 「再推一档」推不动（目标已经快撑满画面了）就别推：只剩一点点平移，看着像镜头没拿稳
      if (tgt.again && z < prevZoom * 1.02) return
      const r = Number.isFinite(tgt.rot) ? tgt.rot : tiltAt(j)
      const ease = tgt.ease || (j === 0 && atSec === 0 && opening ? 'open' : 'snap')
      let goal = frameOf(tgt.tg, z, tgt.center, r)
      // 大画布：z 是落稳那一刻画面上要的缩放，镜头状态里记的要除掉那一刻已经累积的慢推
      const landK = tgt.board ? driftAt(landT) : 1
      if (landK !== 1) goal = Object.assign({}, goal, { s: goal.s / landK })
      /** 这一拍实际走了原计划的几成（自检看「为了不切字少走 / 多走了」用） */
      let walk = 1
      if (!manual) {
        // 这一拍落稳以后、下一拍出发之前画面上有的字（目标自己的不算，它们由「目标框得住」管）
        const nextAt = ti + 1 < targets.length && Number.isFinite(targets[ti + 1].at) ? targets[ti + 1].at : d
        const own = new Set(tgt.tg.items || [])
        // 落稳之前就已经出场走掉的（镜内换图换下去的那张）不算
        const watch = items.filter(
          (it) => TEXT_KINDS.has(it.kind) && !own.has(it) && (Number(it.delay) || 0) < nextAt && !(it.out && it.outAt < atSec + dur0)
        )
        const prevState = beats.length ? beats[beats.length - 1].goal : { lx: 0, ly: 0, s: 1, r: 0 }
        const fit = wholeText(prevState, goal, tgt.tg, watch, atSec + dur0, Math.min(d, nextAt))
        const names = fit.cut.map(textName).join('、')
        // 少走 / 多走一点是悄悄做的（不用模型管）；只有顾不全、或者这一拍干脆不推了才说
        if (fit.failed) {
          // 顾不全：按「切掉的字最少」的那一种走；少到一拍走不到三成就不推了
          if (fit.u < 0.3) {
            notes.push(`${at}：「${tgt.tg.label}」这一拍不推了：怎么推都会把 ${names} 切掉一截`)
            return
          }
          if (fit.u !== 1) {
            goal = fit.goal
            walk = fit.u
          }
          if (fit.left > 0) notes.push(`${at}：推向「${tgt.tg.label}」落稳时 ${names} 顾不全（挑了切得最少的走法，还有 ${fit.left} 处被画框切掉一截）—— 把字和目标摆近一点，或者让字晚点进场`)
        } else if (fit.u < 0.3) {
          notes.push(`${at}：「${tgt.tg.label}」这一拍不推了：一推就把 ${names} 切掉半截（它已经在画面里了）`)
          return
        } else if (fit.u !== 1) {
          goal = fit.goal
          walk = fit.u
        }
      }
      /**
       * 摇得远就走得久：一记 0.85 秒是给「挪小半个画面」的。摇到画外那种大半个到一个画面的距离，
       * 0.85 秒走完峰速一张要挪三分之一画面，糊成一片（出图台第一版就是）。
       * 超出 0.3 个画面的部分每个画面多给 60% 的时间，最多 1.8 倍。手写了 dur 的照写的来。
       */
      const prevGoal = beats.length ? beats[beats.length - 1].goal : { lx: 0, ly: 0 }
      const far = Math.hypot((goal.lx - prevGoal.lx) / W, (goal.ly - prevGoal.ly) / H)
      const stretch = tgt.durSet ? 1 : clamp(1 + (far - 0.3) * 0.6, 1, tgt.board ? BOARD.maxStretch : 1.8)
      const easeDef = FOCUS_EASES[ease] || FOCUS_EASES.snap
      let dur = Math.max(0.15, tgt.dur * stretch * (ease === 'open' ? 1.1 : 1))
      // 跳推一记 0.2 秒（手写了 dur 的照写的）；甩摇至少半秒（太短看不出慢起慢停）
      if (easeDef.dur && !tgt.durSet) dur = easeDef.dur
      if (easeDef.minDur) dur = Math.max(dur, easeDef.minDur)
      // 景深的对焦面：这一拍框住的那几个元件的平均远近（镜头换目标 = 移焦）
      const tgtItems = Array.isArray(tgt.tg.items) ? tgt.tg.items : []
      const zf = tgtItems.length ? Math.exp(tgtItems.reduce((s, it) => s + Math.log(Math.max(0.2, rateNumOf(it, board))), 0) / tgtItems.length) : 1
      // zoom 报的是落稳那一刻画面上的缩放（大画布把慢推算进去）
      beats.push({ at: atSec, dur, ease, goal, label: tgt.tg.label, zoom: goal.s * landK, walk, zf, ...(Number.isInteger(tgt.tg.group) ? { group: tgt.tg.group, far: Math.round(far * 100) / 100 } : {}) })
      prevZoom = goal.s * landK
      lastAt = atSec
    })

    // ③ 起点：开场那一推从第一拍的 0.88 倍推进来；第一个重点进场晚的，先推进整个画面
    const still = { lx: 0, ly: 0, s: 1, r: 0 }
    let start = still
    if (opening) {
      if (!beats.length || beats[0].at > 0) {
        beats.unshift({ at: 0, dur: dur0 * 1.1, ease: 'open', goal: still, label: '画面', zoom: 1 })
        start = { lx: 0, ly: 0, s: FOCUS.openFrom, r: 0 }
        // 补进来的这一拍和后面那一拍至少隔 minGap
        if (beats[1] && beats[1].at < FOCUS.minGap) beats[1].at = FOCUS.minGap
      } else {
        const g = beats[0].goal
        start = { lx: g.lx * 0.5, ly: g.ly * 0.5, s: g.s * FOCUS.openFrom, r: -g.r * 0.5 }
      }
    } else if (beats.length && beats[0].at === 0) {
      start = Object.assign({}, beats[0].goal)
    }
    // 动作是叠上去的（一串 Null）：每拍只记「比上一拍多走多少」，重叠的时候两拍各走各的
    let prev = start
    for (const b of beats) {
      b.dlx = b.goal.lx - prev.lx
      b.dly = b.goal.ly - prev.ly
      b.dlz = Math.log(Math.max(0.05, b.goal.s)) - Math.log(Math.max(0.05, prev.s))
      b.dr = b.goal.r - prev.r
      prev = b.goal
    }
    return {
      start: { lx: start.lx, ly: start.ly, lz: Math.log(Math.max(0.05, start.s)), r: start.r },
      beats,
      drift: num(cs.drift, FOCUS.drift, -0.08, 0.08),
      wiggle: num(cs.wiggle, 0, 0, 40),
      wiggleHz: num(cs.wiggleHz, 1, 0.1, 6),
      blur: num(cs.blur, FOCUS.blur, 0, 1.5)
    }
  }

  /**
   * 聚焦镜头在镜头内 t 秒（已按一拍二取整）的状态。
   * unit = 画面短边 / 1080：wiggle 的振幅按 px@1080 给，预览 480p 和导出 1080p 抖得一样多。
   */
  function focusAt(fp, t, seed, idx, unit) {
    let lx = fp.start.lx
    let ly = fp.start.ly
    let lz = fp.start.lz
    let r = fp.start.r
    for (const b of fp.beats) {
      if (t <= b.at) continue
      const e = FOCUS_EASES[b.ease].fn((t - b.at) / b.dur)
      lx += b.dlx * e
      ly += b.dly * e
      lz += b.dlz * e
      r += b.dr * e
    }
    const s = Math.exp(lz) * Math.max(0.5, 1 + fp.drift * Math.max(0, t))
    if (fp.wiggle > 0) {
      // AE 的 wiggle(频率, 振幅)：两个不成倍数的正弦叠起来 —— 平滑，而且同一时刻永远同一个值
      const w = (fp.wiggle * unit) / s
      const ph = TAU * fp.wiggleHz * t
      lx += w * (0.6 * Math.sin(ph + TAU * rnd(seed, idx, 41)) + 0.4 * Math.sin(ph * 1.73 + TAU * rnd(seed, idx, 42)))
      ly += w * (0.6 * Math.sin(ph * 0.91 + TAU * rnd(seed, idx, 43)) + 0.4 * Math.sin(ph * 1.37 + TAU * rnd(seed, idx, 44)))
    }
    return { lx, ly, s, r }
  }

  /**
   * 景深的对焦面在 t 秒落在多远（视差倍率）：跟着镜头的拍子走 —— 一拍推 / 摇向另一组，对焦面同一条曲线移过去（移焦）。
   * 按对数插（0.55 → 1 和 1 → 1.8 一样「远」）。
   */
  function focusDepthAt(fp, t) {
    if (!fp || !fp.beats.length) return 1
    let lz = Math.log(Number(fp.beats[0].zf) > 0 ? fp.beats[0].zf : 1)
    for (const b of fp.beats) {
      if (t <= b.at) break
      const z = Math.log(Number(b.zf) > 0 ? b.zf : 1)
      const e = (FOCUS_EASES[b.ease] || FOCUS_EASES.snap).fn((t - b.at) / b.dur)
      lz += (z - lz) * e
    }
    return Math.exp(lz)
  }

  /**
   * 冲击震动（砸下 / 印章落地 / 手写的 cam.shakes）：屏幕上的偏移 px 和转角，每一下 0.4 秒内衰减完。
   * 两个不成倍数的正弦 —— 同一时刻永远同一个值。S = 画面短边。
   */
  function shakeAt(shakes, t, S, seed, idx) {
    let x = 0
    let y = 0
    let r = 0
    if (!shakes || !shakes.length) return null
    for (let i = 0; i < shakes.length; i += 1) {
      const k = shakes[i]
      const u = t - k.at
      if (u < 0 || u > 0.4) continue
      const env = Math.exp(-u / 0.1) * k.amp
      const ph = TAU * rnd(seed, idx * 17 + i, 71)
      x += env * Math.sin(TAU * 13 * u + ph) * 0.016 * S
      y += env * Math.cos(TAU * 11 * u + ph * 1.3) * 0.016 * S
      r += env * 0.8 * Math.sin(TAU * 9 * u + ph * 0.7)
    }
    return x || y || r ? { x, y, r } : null
  }

  // ── 镜头之间 ────────────────────────────────────────────────────

  /**
   * 过渡表。第一版默认硬切（只对着 NVIDIA 一条参考片，它的真切点全是硬切）；第五版逐帧看四条参考片后补了两镜合成：
   * 镜头运动、画面里的物件 / 边缘、屏幕、云、景深都能把前后两幕接起来（见下面 pairFrame）。
   */
  const TRANS = {
    cut: { name: '硬切' },
    whip: { name: '甩镜' },
    push: { name: '推镜穿越' },
    blink: { name: '眨眼黑场' },
    white: { name: '白闪' },
    // 物件级转场（第二版）：靠画面里的东西衔接，不是叠化擦除那种效果
    zoomin: { name: '推进物件' },
    tear: { name: '撕纸' },
    page: { name: '翻页' },
    /**
     * 第五版：两镜合成。用户：「讲解主打一个镜头连续……每段素材之间的过渡方式也是有多种，例如借助上一段素材的边缘当作前景」。
     * 逐帧看了金字塔 / 汽车史 / 1930 乌拉圭 / Sam Altman 四条：切点上前后两幕常常同时在画面里 —— 石墙边缘从镜头前划过、
     * 上一幕缩进电视屏幕、小足球接成下一幕的大足球、云团铺满再散开。所以过渡窗口里两镜都画（见 mount 里的 pairFrame）：
     * out = 吃掉上一镜最后几秒、in = 这一镜开头几秒；前半段上一镜实时、下一镜停在第 0 秒，后半段反过来。
     * own：过渡自己带镜头运动（这一镜不再加开场那一推）；from / to：要用上一镜 / 这一镜的一个元件（shot.from / shot.to）。
     */
    through: { name: '穿越', pair: true, out: 0.5, in: 0.45, own: true, from: true },
    pass: { name: '前景划过', pair: true, out: 0.34, in: 0.4, own: true, from: true },
    defocus: { name: '虚焦', pair: true, out: 0.32, in: 0.42 },
    match: { name: '匹配剪', pair: true, out: 0.26, in: 0.62, own: true, from: true, to: true },
    screen: { name: '画中画拉出', pair: true, out: 0, in: 0.95, own: true, to: true },
    slice: { name: '切片', pair: true, out: 0, in: 0.62 },
    shatter: { name: '碎裂', pair: true, out: 0, in: 0.72, from: true },
    grow: { name: '万物生长', pair: true, out: 0, in: 0.9, to: true, own: true },
    cover: { name: '盖上', pair: true, out: 0, in: 0.58 },
    iris: { name: '圆形展开', pair: true, out: 0, in: 0.52, to: true },
    spin: { name: '旋转甩', pair: true, out: 0.3, in: 0.48, own: true },
    cloud: { name: '穿云', pair: true, out: 0.42, in: 0.55 },
    blocks: { name: '色块', pair: true, out: 0.3, in: 0.36 },
    glitch: { name: '故障', pair: true, out: 0.14, in: 0.2 },
    leak: { name: '漏光', pair: true, out: 0.3, in: 0.45 },
    flip: { name: '翻转', pair: true, out: 0.26, in: 0.34, own: true },
    /**
     * 第六版（动态排版）：形状接形状。六条参考片几乎没有硬切，全靠这几种接过去：
     * dot 整屏收进一个圆镜、缩成强调色小点，再在下一镜的主体那里长开；bloom 强调色大圆从一边长进来盖满；
     * slide 两张卡片横着推走 / 推进；liquid 一道液柱倒下来、液面涨满全屏再退下去。
     */
    dot: { name: '收成圆点', pair: true, out: 0.5, in: 0.62, own: true, from: true, to: true },
    bloom: { name: '色块圆盖', pair: true, out: 0.42, in: 0.3 },
    slide: { name: '卡片横滑', pair: true, out: 0.24, in: 0.42, own: true },
    liquid: { name: '液体灌满', pair: true, out: 0.7, in: 0.5 },
    /**
     * 第七版（22 条参考片里反复出现、前面没有的）：
     * negative 切点上插 1–2 帧负片（去色反相，闪回感；几乎每条 EarnEdits 的大切点都有）、tv 老电视切台（过曝 → 雪花扫描线 → 中间一块白 → 新画面）、
     * lights 黑底「开灯」从中间亮起来；sphere 上一镜鼓成一颗球、缩成这一镜里的一个东西（transTo，眼球 / 硬币 / 地球）、
     * shutter 卷帘门放下来再卷上去、curtain 红丝绒幕布合上再拉开。
     */
    negative: { name: '负片闪' },
    tv: { name: '老电视切台' },
    lights: { name: '开灯' },
    sphere: { name: '鼓成球', pair: true, out: 0.42, in: 0.45, own: true, to: true },
    shutter: { name: '卷帘门', pair: true, out: 0.3, in: 0.36 },
    curtain: { name: '舞台幕布', pair: true, out: 0.22, in: 0.42 }
  }
  const TRANS_KEYS = Object.keys(TRANS)
  /** 过渡方向（pass / slice / cover / blocks / spin 用；不写按 whipDir，再不写各自有默认） */
  const TRANS_DIRS = ['up', 'down', 'left', 'right']

  /**
   * 两镜合成的过渡在这一镜开头吃多少秒（in）、在上一镜最后吃多少秒（out）。
   * transSec = 整个过渡多长（秒，按比例放慢 / 加快两半）；两半各按自己那一镜的长度夹住（上一镜最多 45%、这一镜最多一半）。
   */
  function pairSecs(shot, prev) {
    const T = shot && TRANS[shot.trans]
    if (!T || !T.pair) return null
    const k = Number(shot.transSec) > 0 ? clamp(Number(shot.transSec) / Math.max(0.05, T.out + T.in), 0.5, 2.2) : 1
    return { out: prev ? Math.min(T.out * k, prev.d * 0.45) : 0, in: Math.min(T.in * k, shot.d * 0.5) }
  }

  /**
   * 推进物件（zoomin）：上一镜最后 0.45 秒冲着画面里的一个物件（from = 上一镜的元件序号，默认最大的那张贴纸 / 卡片）
   * 越推越快、一直放大到铺满画面（约 5 倍），切进这一镜时它从 1.25 倍接着落下来 —— 「贴纸放大铺满画面，变成下一镜的底」
   * 「镜头推进照片里」。下一镜的底用同一张图（或它的特写）最像。
   */
  const ZOOMIN_OUT_SEC = 0.45
  const ZOOMIN_TO = 5
  const ZOOMIN_IN_SEC = 0.5
  const ZOOMIN_FROM = 1.25
  /** 撕纸：上一镜的最后一张画面从左往右被撕开（撕边带白色纸芯），露出这一镜 */
  const TEAR_SEC = 0.55
  /** 翻页：一张纸从右边扫过来盖住画面（上一镜最后 0.4 秒），在全盖住的那一刻切，再往左扫走（这一镜头 0.4 秒） */
  const PAGE_SEC = 0.4

  /**
   * 推镜穿越：EarnEdits 换大段落的那一下 —— 上一镜最后 0.3 秒加速往里推（ease-in，速度越来越快），
   * 「在速度最快的那一帧切」，这一镜从远处（0.7 倍）接着冲进来、带着速度减速落稳。
   * 教程原话是把 Z 从 -470 推到 -770、「所有的力都在这一下」，标记打在速度峰值上、所有层在那儿一刀切。
   */
  const PUSH_IN_SEC = 0.6
  const PUSH_OUT_SEC = 0.3
  const PUSH_FROM = 0.7
  const PUSH_TO = 1.45

  /** 推镜穿越在这一刻额外推了多少（>1 推近、<1 还在远处），按层的视差倍率再放大 */
  function pushOf(shot, ltq, next) {
    let f = 1
    if (shot.trans === 'push') f *= lerp(PUSH_FROM, 1, FOCUS_EASES.open.fn(ltq / PUSH_IN_SEC))
    // 推进物件进来的这一镜：从 1.25 倍接着往下落（上一镜是冲着物件推进去的，这里接着那股劲）
    if (shot.trans === 'zoomin') f *= lerp(ZOOMIN_FROM, 1, E.out(ltq / ZOOMIN_IN_SEC))
    if (next && next.trans === 'push') {
      const outSec = Math.min(PUSH_OUT_SEC, shot.d * 0.5)
      const r = shot.d - ltq
      if (r < outSec) f *= lerp(1, PUSH_TO, E.in(1 - r / outSec))
    }
    return f
  }

  /**
   * 甩镜方向 = 画面往哪走。up = 画面往上走（东西从下面甩进来、往上面甩出去），参考片开场就是这一下。
   * 向量是「入画那一刻画面被推开的方向」：up 时画面一开始在下面（+y），往上收回 0。
   */
  const DIRS = { up: { x: 0, y: 1 }, down: { x: 0, y: -1 }, left: { x: 1, y: 0 }, right: { x: -1, y: 0 } }
  const DIR_KEYS = Object.keys(DIRS)
  /** 甩进来时画面一开始被推开多远（画面高 / 宽的比例，再乘层的倍率）*/
  const WHIP_IN = 1.15
  /** 甩出去时最后推开多远 */
  const WHIP_OUT = 0.9
  /** 上一镜甩出去用多久（实测电脑冲出画面约 8 帧） */
  const WHIP_OUT_SEC = 0.3

  // ── 入场 ────────────────────────────────────────────────────────

  /**
   * 入场。type / words 不做几何动作，靠「露出几个字」（见 revealCount）。
   * fly 是参考片里手机 / 标签卡那种：从画外大尺寸、带倾斜飞进来，边走边缩边转正，expo 减速落位。
   */
  const ENTERS = {
    pop: { name: '弹出' },
    fly: { name: '飞入' },
    rise: { name: '升起' },
    blur: { name: '虚入' },
    type: { name: '逐字打出', reveal: 'char' },
    words: { name: '逐词出现', reveal: 'word' },
    none: { name: '直接出现' },
    /**
     * 第五版：入场多了一倍多。用户：「素材也只有简单的入场」。参考片里物件是掉下来砸地上、发牌一样一张张甩出来、
     * 像纸一样展开、挂钉子上摆进来、从地平线后面冒出来、照片由白显影出来……sec 是默认时长（inSec 不写时用）。
     */
    drop: { name: '掉落回弹', sec: 0.55 },
    slam: { name: '砸下', sec: 0.34 },
    spin: { name: '旋入', sec: 0.5 },
    flip: { name: '翻入', sec: 0.46 },
    unfold: { name: '展开', sec: 0.42 },
    swing: { name: '摆入', sec: 0.95 },
    slide: { name: '滑入', sec: 0.42 },
    zoom: { name: '由远及近', sec: 0.5 },
    bounce: { name: '弹跳', sec: 0.62 },
    wipe: { name: '擦出', sec: 0.45 },
    deal: { name: '发牌', sec: 0.45 },
    stick: { name: '拍上', sec: 0.24 },
    iris: { name: '圆形展开', sec: 0.42 },
    emerge: { name: '冒出', sec: 0.48 },
    glitch: { name: '故障闪入', sec: 0.36 },
    develop: { name: '显影', sec: 0.85 },
    scatter: { name: '碎片聚合', sec: 0.62 },
    // 第六版（动态排版）：从一个点长出来、略冲过头 —— 圆点、圆环、符号、胶囊都这么出
    grow: { name: '长出来', sec: 0.42 },
    // 第七版：字母乱序拼出（每一拍随机多亮几个，MICHELIN GUIDE / Kings / EDITORS 那种）；签名一样从左往右写出来（软边，Jensen Huang 那条）
    scramble: { name: '乱序拼出', reveal: 'char' },
    write: { name: '写出来', sec: 0.9 }
  }
  const ENTER_KEYS = Object.keys(ENTERS)
  /** 砸下 / 掉落：落地（冲击）那一刻在入场的几成处 —— 镜头震一下、音效落在这里 */
  const ENTER_HIT = { slam: 0.5, drop: 0.58 }

  /**
   * 入场：返回
   * { a 不透明度, s 缩放, sx / sy 绕支点的单向缩放, dx / dy（画面比例）, rot 度, prot 绕支点转的度数, pivot 'c' | 'top' | 'bottom',
   *   blur（短边比例）, bright 亮度, sat 饱和度, chroma 色散 0–1, clip 露出的范围（wipe / iris / emerge）, emerge 往下藏了几个自身高度, tiles 碎片聚合进度 }
   */
  function enterOf(kind, p, it, seed, salt) {
    const still = { a: 1, s: 1, sx: 1, sy: 1, dx: 0, dy: 0, rot: 0, prot: 0, pivot: 'c', blur: 0, bright: 1, sat: 1, chroma: 0, clip: null, emerge: 0, tiles: null }
    if (p >= 1 || kind === 'none' || kind === 'type' || kind === 'words' || kind === 'scramble' || kind === 'write') return still
    const o = Object.assign({}, still)
    const q = clamp01(p)
    const sd = seed || 0
    const sl = salt || 0
    const from = it && typeof it.from === 'string' ? it.from : ''
    if (kind === 'fly') {
      // 四次方减速：手机升起那一下前几帧冲得很快、后半程慢慢落位，大约 20 帧走完
      const k = 1 - (1 - q) ** 4
      const f = from === 'left' || from === 'right' || from === 'top' ? from : 'bottom'
      const vertical = f === 'bottom' || f === 'top'
      const dist = (1 - k) * (vertical ? 0.85 : 0.9)
      // 从下面来的是「镜头前的大特写升起来」（手机那一下从 1.8 倍缩到 1），从侧面来的只大一点
      o.s = lerp(vertical ? 1.8 : 1.15, 1, k)
      o.dx = f === 'left' ? -dist : f === 'right' ? dist : 0
      o.dy = f === 'top' ? -dist : f === 'bottom' ? dist : 0
      o.rot = (1 - k) * (f === 'right' || f === 'top' ? -16 : 16)
      return o
    }
    if (kind === 'rise') {
      const k = E.expo(q)
      return Object.assign(o, { a: clamp01(q * 2.4), s: lerp(0.88, 1, k), dy: (1 - k) * 0.12 })
    }
    if (kind === 'blur') {
      const k = E.expo(q)
      return Object.assign(o, { a: clamp01(q * 2.2), s: lerp(0.92, 1, k), blur: (1 - k) * 0.02 })
    }
    if (kind === 'drop') {
      // 从上面掉下来（越掉越快），落地压扁一下、弹起一点再站稳 —— 支点在底边，压扁时脚不离地
      const hit = ENTER_HIT.drop
      if (q < hit) {
        const k = (q / hit) ** 2
        return Object.assign(o, { a: clamp01(q * 8), dy: -(1 - k) * 0.62, rot: (1 - k) * rsym(sd, sl, 51) * 9 })
      }
      const u = (q - hit) / (1 - hit)
      const w = Math.sin(Math.PI * Math.min(1, u * 1.6)) * (1 - u)
      return Object.assign(o, { pivot: 'bottom', sy: 1 - 0.2 * Math.max(0, w), sx: 1 + 0.14 * Math.max(0, w), dy: -0.03 * Math.max(0, Math.sin(Math.PI * clamp01((u - 0.4) / 0.6))) })
    }
    if (kind === 'slam') {
      // 从镜头前 2.5 倍砸到原大（越砸越快，带一点虚），落地那一下压一点再回来；镜头同时震一下（plan 里排的 shakes）
      const hit = ENTER_HIT.slam
      if (q < hit) {
        const k = E.in(q / hit)
        return Object.assign(o, { a: clamp01(q * 6), s: lerp(2.5, 1, k), blur: (1 - k) * 0.012 })
      }
      const u = (q - hit) / (1 - hit)
      return Object.assign(o, { s: 1 - 0.07 * Math.sin(Math.PI * u) * (1 - u) })
    }
    if (kind === 'spin') {
      const k = E.out(q)
      return Object.assign(o, { a: clamp01(q * 4), s: Math.max(0.001, E.back(q, 1.6)), rot: -(1 - k) * 300 * (rnd(sd, sl, 52) > 0.5 ? 1 : -1) })
    }
    if (kind === 'grow') {
      // 从一个点长出来：缩放 0 → 1、冲过头一点（back 1.4）；透明度很快就满（它是「长」出来的，不是淡入）
      return Object.assign(o, { a: clamp01(q * 6), s: Math.max(0.001, E.back(q, 1.4)) })
    }
    if (kind === 'flip') {
      // 卡片绕竖轴翻过来：从侧面（90°）转正，转过头一点点；侧着的时候暗一点（像有光）
      const ang = ((1 - E.back(q, 1.3)) * 90 * Math.PI) / 180
      const c = Math.abs(Math.cos(ang))
      return Object.assign(o, { a: clamp01(q * 8), sx: Math.max(0.02, c), bright: 0.55 + 0.45 * c })
    }
    if (kind === 'unfold') {
      // 像一张折着的纸从上沿往下展开
      return Object.assign(o, { a: clamp01(q * 8), pivot: 'top', sy: Math.max(0.02, E.back(q, 1.4)), bright: 0.72 + 0.28 * clamp01(q * 1.3) })
    }
    if (kind === 'swing') {
      // 挂在钉子上摆进来：绕上沿，阻尼摆几下停住
      const amp = 64 * (rnd(sd, sl, 53) > 0.5 ? 1 : -1)
      return Object.assign(o, { a: clamp01(q * 10), pivot: 'top', prot: amp * Math.exp(-3.2 * q) * Math.cos(TAU * 1.6 * q) * (1 - q) })
    }
    if (kind === 'slide') {
      const k = E.expo(q)
      const f = from === 'right' || from === 'top' || from === 'bottom' ? from : 'left'
      const d = (1 - k) * 1.05
      return Object.assign(o, { dx: f === 'left' ? -d : f === 'right' ? d : 0, dy: f === 'top' ? -d : f === 'bottom' ? d : 0, blur: (1 - k) * 0.008 })
    }
    if (kind === 'zoom') {
      // 从很远的地方飞过来：很小、很虚 → 原大
      const k = E.expo(q)
      return Object.assign(o, { a: clamp01(q * 3), s: lerp(0.12, 1, k), blur: (1 - k) ** 2 * 0.018 })
    }
    if (kind === 'bounce') return Object.assign(o, { a: clamp01(q * 8), s: Math.max(0.001, E.elastic(q)) })
    if (kind === 'wipe') return Object.assign(o, { clip: { kind: 'wipe', k: E.out(q), from: from || 'left' } })
    if (kind === 'deal') {
      // 发牌：从下面（牌堆）甩出来、带着转，落位时略冲过头；相邻两张左右交替
      const k = E.back(q, 1.25)
      const sg = sl % 2 ? 1 : -1
      return Object.assign(o, { dx: (1 - k) * 0.22 * sg, dy: (1 - k) * 0.9, rot: (1 - k) * 34 * sg, s: lerp(0.82, 1, clamp01(k)) })
    }
    if (kind === 'stick') {
      // 一巴掌拍上去：大一点、歪一点，一下就贴住
      const k = E.out(q)
      return Object.assign(o, { a: clamp01(q * 6), s: lerp(1.22, 1, k), rot: (1 - k) * rsym(sd, sl, 54) * 8 })
    }
    if (kind === 'iris') return Object.assign(o, { clip: { kind: 'iris', k: E.out(q) } })
    if (kind === 'emerge') {
      // 从一条看不见的地平线后面冒出来（底边以下藏着），冲过头一点再落位
      return Object.assign(o, { clip: { kind: 'emerge' }, emerge: 1 - E.back(q, 1.5) })
    }
    if (kind === 'glitch') {
      // 故障闪入：亮灭几下 + 左右错位 + 红青色散，越来越稳
      const f = Math.min(11, Math.floor(q * 12))
      const on = [1, 0, 1, 1, 0, 1, 0, 1, 1, 1, 1, 1][f]
      return Object.assign(o, { a: on ? 1 : 0.12, dx: on ? rsym(sd, sl * 31 + f, 55) * 0.025 * (1 - q) : 0, chroma: 1 - q })
    }
    if (kind === 'develop') {
      // 拍立得显影：先是一片发白、发灰、发虚，慢慢出颜色、变实
      const k = E.out(q)
      return Object.assign(o, { a: clamp01(q * 5), bright: lerp(2.3, 1, k), sat: lerp(0.08, 1, k), blur: (1 - k) * 0.008 })
    }
    if (kind === 'scatter') return Object.assign(o, { tiles: { k: q } })
    // pop：带一点过冲
    const k = E.back(q, 2)
    return Object.assign(o, { a: clamp01(q * 3), s: lerp(0.72, 1, k) })
  }

  // ── 物件自己的动画（anim）───────────────────────────────────────

  /**
   * 物件进场以后自己做的动作（第五版）。用户：「素材本身没有如何动画，例如当配音当中有美元相关的内容时，现在的效果就是一张美元图……
   * 可以做一个扑克牌一样扇形展开，然后收回」。
   * - 一张变多张（copies）：fan 扇形展开再收回、spread 摊成一排、stack 一张张叠高、burst 炸开、orbit 环绕；
   * - 自己动：pulse 心跳、shake 抖、wobble 果冻、flip 翻面、spin3d 立体转、cross 横穿画面；
   * - 加一层：shine 扫光、sparkle 闪光、ring 波纹、glow 光晕。
   * sec = 默认的 animSec（展开类 = 展开后停多久；循环类 = 一个周期；cross = 0 表示用完这一镜剩下的时间）。
   */
  const ANIMS = {
    fan: { name: '扇形展开', copies: true, sec: 1.1 },
    spread: { name: '摊成一排', copies: true, sec: 1.1 },
    stack: { name: '叠高', copies: true, sec: 1 },
    burst: { name: '炸开', copies: true, sec: 0.9 },
    orbit: { name: '环绕', copies: true, sec: 3 },
    pulse: { name: '心跳', sec: 1.1 },
    shake: { name: '抖动', sec: 1.4 },
    wobble: { name: '果冻', sec: 1.6 },
    flip: { name: '翻面', sec: 1.6 },
    spin3d: { name: '立体转', sec: 2.4 },
    cross: { name: '横穿', sec: 0 },
    shine: { name: '扫光', sec: 2.2 },
    sparkle: { name: '闪光', sec: 1.4 },
    ring: { name: '波纹', sec: 1.2 },
    glow: { name: '光晕', sec: 2 },
    // 第七版：轮胎 / 硬币 / 球从一边滚进来停住（转的角度 = 走过的路 / 半径，不打滑）；旗子 / 布 / 纸飘（竖条按正弦错开，网格变形那一路）
    roll: { name: '滚进来', sec: 0.9 },
    wave: { name: '飘动', sec: 1.4 }
  }
  const ANIM_KEYS = Object.keys(ANIMS)
  /** 展开 / 收回各用多久 */
  const ANIM_OPEN = 0.42
  const ANIM_CLOSE = 0.32
  /** 一张变几张（count 不写时）*/
  const ANIM_COUNT = { fan: 5, spread: 4, stack: 5, burst: 10, orbit: 6 }

  /** 展开类的开合程度 0–1（开 → 停 animSec → 收；close:false 不收） */
  function animOpen(it, t) {
    const hold = Number(it.animSec) > 0 ? Number(it.animSec) : ANIMS[it.anim].sec
    if (t <= 0) return 0
    const open = E.back(t / ANIM_OPEN, 1.5)
    if (it.close === false || t < ANIM_OPEN + hold) return open
    return Math.max(0, 1 - E.in((t - ANIM_OPEN - hold) / ANIM_CLOSE))
  }

  /** stack 的所有副本必须在 animSec 内落定；渲染、停稳判断和音效共用。 */
  function stackSchedule(sec, n) {
    const total = Math.max(0.12, Number(sec) || 1)
    const copies = Math.max(1, n - 1)
    const fall = copies === 1 ? total : clamp(total * 0.28, 0.12, 0.32)
    const stagger = copies <= 1 ? 0 : Math.max(0, (total - fall) / (copies - 1))
    return { fall, stagger, end: (copies - 1) * stagger + fall }
  }

  /**
   * 物件自己的动画在这一刻的样子（t = 从 animAt 起的秒，可能 < 0 = 还没开始）。bb = 物件在层坐标里的外框。
   * 返回 { base: 本体的变换 { dx, dy, s, sx, sy, rot, pivot, bright, mirror }, behind / front: 复制出来的几张 [{ dx, dy, s, rot, a, pivot }],
   *        fx: 'shine' | 'sparkle' | 'ring' | 'glow' 加的那一层的进度 }。dx / dy 是 px（层坐标）。
   */
  function animState(it, t, bb, W, H, seed, salt) {
    const out = { base: null, behind: [], front: [], fx: null }
    const kind = it.anim
    // 滚进来的东西在开始滚之前待在画外（不是先在原位露一下再跳出去）
    if (!kind || !ANIMS[kind] || (t < 0 && kind !== 'roll')) return out
    const sec = Number(it.animSec) > 0 ? Number(it.animSec) : ANIMS[kind].sec
    const n = clamp(Math.round(Number(it.count) > 0 ? Number(it.count) : ANIM_COUNT[kind] || 1), 2, 14)
    const amp = Number(it.amp) > 0 ? clamp(Number(it.amp), 0.2, 3) : 1
    const S = Math.min(W, H)
    // 第七版：飘动在画的时候做（drawWave），这里不改变换
    if (kind === 'wave') return out
    if (kind === 'roll') {
      // 从 from 那边（默认左边）滚进来停在原位：位移按 out 曲线收，转角 = 位移 / 半径（不打滑），停稳后不再转
      const k = E.out(clamp01(Math.max(0, t) / Math.max(0.1, sec)))
      const side = it.from === 'right' ? 1 : -1
      const dx = side * (1 - k) * W * 0.95 * amp
      const r = Math.max(4, Math.min(bb.w, bb.h) / 2)
      out.base = { dx, rot: ((dx / r) * 180) / Math.PI }
      return out
    }
    if (kind === 'fan') {
      // 扑克牌扇形：支点在下沿往上一点，最上面那张（本体）转到最右边，其余在后面依次排开；收回时只剩一张。
      const k = animOpen(it, t)
      if (k <= 0.0005) return out
      const spread = (Number(it.spread) > 0 ? clamp(Number(it.spread), 10, 300) : 64) * amp
      const ang = (i) => (-spread / 2 + (spread * i) / (n - 1)) * k
      // 把完整扇面收进左右画框：运行时的包络也安全，不能只让本体过 guard。
      const avail = Math.max(bb.w * 0.55, Math.min(bb.x, W - bb.x) * 2 * 0.94)
      const fanW = bb.w + 2 * bb.h * Math.abs(Math.sin(((spread * Math.min(1.2, Math.abs(k))) / 2 / 180) * Math.PI))
      const fit = Math.min(1, avail / Math.max(1, fanW))
      const scale = lerp(1, fit, clamp01(Math.abs(k)))
      for (let i = 0; i < n - 1; i += 1) out.behind.push({ dx: 0, dy: 0, s: scale, rot: ang(i), a: 1, pivot: 'fan' })
      out.base = { s: scale, rot: ang(n - 1), pivot: 'fan' }
      return out
    }
    if (kind === 'spread') {
      // 一摞摊成一排，停一会再收回；闭合态只画本体。整排过宽时所有卡一起缩到画框内。
      const k = animOpen(it, t)
      if (k <= 0.0005) return out
      let gap = bb.w * 0.66 * (Number(it.spread) > 0 ? clamp(Number(it.spread), 0.3, 2) : 1)
      const avail = Math.max(bb.w * 0.55, Math.min(bb.x, W - bb.x) * 2 * 0.94)
      const desiredW = bb.w + (n - 1) * gap * Math.min(1.2, Math.abs(k))
      const fit = Math.min(1, avail / Math.max(1, desiredW))
      const scale = lerp(1, fit, clamp01(Math.abs(k)))
      gap *= fit
      for (let i = 0; i < n - 1; i += 1) {
        const off = (i - (n - 1) / 2) * gap * k
        out.behind.push({ dx: off, dy: 0, s: scale, rot: rsym(seed, salt * 7 + i, 61) * 5 * k, a: 1 })
      }
      out.base = { dx: ((n - 1) / 2) * gap * k, s: scale, rot: rsym(seed, salt, 62) * 4 * k }
      return out
    }
    if (kind === 'stack') {
      // 一张张从上面落下来叠高（硬币、书、箱子）；最后一张严格在 animSec 结束时落定。
      const timing = stackSchedule(sec, n)
      for (let i = 1; i < n; i += 1) {
        const u = (t - (i - 1) * timing.stagger) / timing.fall
        if (u <= 0) continue
        const k = E.out(u)
        const land = -i * bb.h * 0.17
        out.front.push({ dx: rsym(seed, salt * 11 + i, 63) * bb.w * 0.07, dy: lerp(land - H * 0.35, land, k), s: 1, rot: rsym(seed, salt * 11 + i, 64) * 7, a: clamp01(u * 4) })
      }
      return out
    }
    if (kind === 'burst') {
      // 炸开：一圈小一号的复制往外飞、带转、往下坠、淡掉；本体留在原地
      const u = clamp01(t / sec)
      if (u >= 1) return out
      const k = E.out(u)
      for (let i = 0; i < n; i += 1) {
        const a = (TAU * i) / n + rsym(seed, salt * 13 + i, 65) * 0.4
        const dist = (0.22 + 0.16 * rnd(seed, salt * 13 + i, 66)) * S * amp * k
        out.front.push({ dx: Math.cos(a) * dist, dy: Math.sin(a) * dist + 0.35 * S * u * u, s: 0.5, rot: rsym(seed, salt * 13 + i, 67) * 540 * u, a: 1 - E.smooth((u - 0.6) / 0.4) })
      }
      return out
    }
    if (kind === 'orbit') {
      // 一圈小的绕着它转：转到后面的画在本体后面、转到前面的画在前面，前面的大一点 —— 像在三维里转
      const rx = bb.w * 0.82 * amp
      const ry = bb.h * 0.22 * amp
      for (let i = 0; i < n; i += 1) {
        const a = TAU * (i / n + t / sec)
        const z = Math.sin(a)
        const c = { dx: Math.cos(a) * rx, dy: z * ry, s: 0.3 * (1 + 0.28 * z), rot: 0, a: clamp01(t * 3) }
        if (z < 0) out.behind.push(c)
        else out.front.push(c)
      }
      return out
    }
    const ph = TAU * rnd(seed, salt, 68)
    if (kind === 'pulse') {
      // 心跳：一个周期里「咚咚」两下
      const u = (t % sec) / sec
      const beat = (c) => Math.exp(-(((u - c) / 0.06) ** 2))
      out.base = { s: 1 + 0.085 * amp * (beat(0.1) + 0.6 * beat(0.32)) }
      return out
    }
    if (kind === 'shake') {
      // 抖：每个周期抖 0.45 秒（闹钟响、手机振、生气）
      const u = t % sec
      const on = u < 0.45 ? Math.sin((Math.PI * u) / 0.45) : 0
      out.base = { dx: Math.sin(TAU * 17 * t + ph) * 0.012 * S * amp * on, rot: Math.sin(TAU * 23 * t + ph) * 5 * amp * on }
      return out
    }
    if (kind === 'wobble') {
      // 果冻：落地后压扁拉长地颤几下（支点在底边），每个周期来一次
      const u = t % sec
      const w = Math.exp(-4.2 * u) * Math.sin(TAU * 3.2 * u) * 0.13 * amp
      out.base = { sx: 1 + w, sy: 1 - w, pivot: 'bottom' }
      return out
    }
    if (kind === 'flip' || kind === 'spin3d') {
      // 翻面：每个周期绕竖轴翻一圈（0.5 秒翻完、其余时间停着）；立体转：一直匀速转。转到背面时左右镜像、暗一点
      const a = kind === 'flip' ? TAU * E.smooth(clamp01((t % sec) / 0.5)) : (TAU * t) / sec
      const c = Math.cos(a)
      out.base = { sx: Math.max(0.02, Math.abs(c)), mirror: c < 0, bright: c < 0 ? 0.72 : 0.82 + 0.18 * Math.abs(c) }
      return out
    }
    if (kind === 'cross') {
      // 横穿：从画面一边开到另一边（车开过去、飞机飞过去），路过它自己的位置在一半的时候；带一点颠
      const dur = sec > 0 ? sec : Math.max(0.6, Number(it.__crossSec) || 2)
      const u = clamp01(t / dur)
      const dir = it.from === 'right' ? -1 : 1
      out.base = { dx: dir * lerp(-1, 1, u) * W * 0.95, dy: Math.sin(TAU * 5 * t) * 0.005 * S }
      return out
    }
    // 加一层的：进度交给画的那边
    out.fx = { kind, t, sec, u: (t % sec) / sec, amp }
    return out
  }

  /**
   * 打字 / 逐词：这一刻露出几个字（不含 | 分行符）。
   *
   * 实测：YOU TALK 8 个字母约 18 帧打完（≈0.075 秒一个），ALL ALREADY ON BOARD 约 5 帧一个词（≈0.18 秒）。
   * 有空格就按空格切词（| 也算词界）；中文没有空格，按 | 分的行一行一行出。
   */
  function revealCount(it, t) {
    // 和元件排版同一个口径：按 | 分行、每行去掉首尾空白（不然「AT | COMPUTEX」会多数两个空格，提前打完）；
    // 行内标记 ==词== / ~~词~~ 的符号不算字
    const lines = plainLines(it.text)
    let total = 0
    for (const line of lines) total += [...line].length
    if (t < 0 || !total) return 0
    if (it.enter === 'type' || it.enter === 'scramble') {
      // 乱序拼出比打字快（MICHELIN GUIDE 13 个字母约 0.6 秒拼齐）
      const per = Number(it.charSec) > 0 ? Number(it.charSec) : it.enter === 'scramble' ? 0.045 : 0.075
      return Math.min(total, Math.floor(t / per + 1e-6) + 1)
    }
    // 逐词：词尾 = 空格前的那个字、行尾。中文一行没有空格，就是一行一个「词」
    const ends = []
    let idx = 0
    for (const line of lines) {
      const arr = [...line]
      for (let i = 0; i < arr.length; i += 1) {
        idx += 1
        const next = arr[i + 1]
        if (next === undefined || (!/\s/.test(arr[i]) && /\s/.test(next))) ends.push(idx)
      }
    }
    const per = Number(it.wordSec) > 0 ? Number(it.wordSec) : 0.18
    const n = Math.min(ends.length, Math.floor(t / per + 1e-6) + 1)
    return ends[n - 1]
  }

  // ── 行内标记的画法（title / label / band / doc 共用）────────────

  /** 排好的几行里标记的位置：[{ kind, x0, x1, y }]（只算已经露出来的字）。rows[i] = { lay: [[字, 左 x]…], y } */
  function markSpans(ctx, ml, rows, limit) {
    const spans = []
    let shown = 0
    ml.forEach((line, i) => {
      const r = rows[i]
      if (!r) return
      const vis = Math.max(0, Math.min(r.lay.length, (limit === undefined ? Infinity : limit) - shown))
      for (const m of line.marks) {
        const to = Math.min(m.to, vis)
        if (to <= m.from || !r.lay[m.from]) continue
        const last = r.lay[to - 1]
        spans.push({ kind: m.kind, x0: r.lay[m.from][1], x1: last[1] + ctx.measureText(last[0]).width, y: r.y })
      }
      shown += r.lay.length
    })
    return spans
  }
  /** 按阅读顺序把进度 p（0–1）分给每一段：一段划完再划下一段 */
  function sweep(spans, p) {
    const total = spans.reduce((s, sp) => s + Math.max(1, sp.x1 - sp.x0), 0)
    let left = total * clamp01(p)
    return spans.map((sp) => {
      const w = Math.max(1, sp.x1 - sp.x0)
      const f = clamp01(left / w)
      left -= w
      return f
    })
  }
  /**
   * 荧光笔：一条略斜（约 -1°）的粗色带、两头毛糙，从左往右划过去（MGKit.collage 的 highlight 画法）。
   * top / bottom：色带上下沿相对字中线（字号的倍数）；padX：两头多出去多少（px）。
   */
  function drawMarker(ctx, sp, f, size, color, top, bottom, padX) {
    if (f <= 0) return
    const x0 = sp.x0 - padX
    const x1 = lerp(x0, sp.x1 + padX, f)
    const tilt = -0.0175 * (x1 - x0)
    const y0 = sp.y + top * size
    const y1 = sp.y + bottom * size
    const j = size * 0.045
    ctx.save()
    ctx.fillStyle = color
    ctx.globalAlpha *= 0.92
    ctx.beginPath()
    ctx.moveTo(x0, y0)
    ctx.lineTo(x1, y0 + tilt)
    ctx.lineTo(x1 + j, lerp(y0, y1, 0.3) + tilt)
    ctx.lineTo(x1 - j * 0.4, lerp(y0, y1, 0.55) + tilt)
    ctx.lineTo(x1 + j * 0.7, lerp(y0, y1, 0.8) + tilt)
    ctx.lineTo(x1, y1 + tilt)
    ctx.lineTo(x0, y1)
    ctx.lineTo(x0 - j * 0.6, lerp(y0, y1, 0.7))
    ctx.lineTo(x0 + j * 0.3, lerp(y0, y1, 0.45))
    ctx.lineTo(x0 - j, lerp(y0, y1, 0.2))
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }
  /** 删除线：一笔略斜（约 -2.5°）的粗线，从左往右划过去 */
  function drawStrike(ctx, sp, f, size, color) {
    if (f <= 0) return
    const x0 = sp.x0 - size * 0.06
    const x1 = lerp(x0, sp.x1 + size * 0.06, f)
    const k = Math.tan((-2.5 * Math.PI) / 180)
    const xm = (sp.x0 + sp.x1) / 2
    const yc = sp.y + size * 0.03
    ctx.save()
    ctx.strokeStyle = color
    ctx.lineCap = 'round'
    ctx.lineWidth = Math.max(1, size * 0.1)
    ctx.beginPath()
    ctx.moveTo(x0, yc + k * (x0 - xm))
    ctx.lineTo(x1, yc + k * (x1 - xm))
    ctx.stroke()
    ctx.restore()
  }
  /** 画荧光笔色带，返回「这个字被划到了没有」（划到的字换深色） */
  function markedGlyphs(ctx, spans, p, size, color, top, bottom, padX) {
    const hls = spans.filter((s) => s.kind === 'hl')
    if (!hls.length) return () => false
    const f = sweep(hls, p)
    const reach = hls.map((sp, k) => {
      drawMarker(ctx, sp, f[k], size, color, top, bottom, padX)
      return f[k] > 0 ? lerp(sp.x0 - padX, sp.x1 + padX, f[k]) : -Infinity
    })
    return (gx, gy) => hls.some((sp, k) => Math.abs(sp.y - gy) < 0.5 && gx >= sp.x0 - 0.5 && gx < sp.x1 - 0.5 && gx + size * 0.3 < reach[k])
  }
  function strikeSpans(ctx, spans, p, size, color) {
    const ss = spans.filter((s) => s.kind === 'strike')
    if (!ss.length) return
    const f = sweep(ss, p)
    ss.forEach((sp, k) => drawStrike(ctx, sp, f[k], size, color))
  }

  /** 图表卡 / 新闻卡的纸卡：圆角 + 往右下的软投影 */
  function paperCard(ctx, x, y, w, h, fill, r, W) {
    ctx.save()
    ctx.shadowColor = rgba('#000000', 0.32)
    ctx.shadowBlur = W * 0.022
    ctx.shadowOffsetX = W * 0.005
    ctx.shadowOffsetY = W * 0.011
    ctx.fillStyle = fill
    rr(ctx, x - w / 2, y - h / 2, w, h, r)
    ctx.fill()
    ctx.restore()
  }
  /** 卷角投影：照片卡 / 纸卡两个下角往上翘，角下面的影子更深、更往外 */
  function curlShadow(ctx, x, y, w, h, W) {
    ctx.save()
    ctx.shadowColor = rgba('#000000', 0.38)
    ctx.shadowBlur = W * 0.018
    ctx.fillStyle = rgba('#000000', 0.28)
    for (const side of [-1, 1]) {
      ctx.save()
      ctx.translate(x + side * w * 0.36, y + h / 2 - h * 0.05)
      ctx.rotate((side * 4 * Math.PI) / 180)
      ctx.shadowOffsetY = W * 0.012
      ctx.fillRect(-w * 0.13, -h * 0.03, w * 0.26, h * 0.06)
      ctx.restore()
    }
    ctx.restore()
  }
  /** 贴纸上的胶带 / 图钉：tape 'top' 顶上一条、'corners' 两个上角各一条；pin 顶上一颗图钉 */
  function stickOn(ctx, it, w, h, seed, salt, unit, look) {
    const tape = it.tape
    if (tape === 'top') drawTape(ctx, rsym(seed, salt, 141) * w * 0.08, -h / 2 - h * 0.01, Math.max(w * 0.36, 60 * unit), Math.max(h * 0.09, 26 * unit), -4 + 8 * rnd(seed, salt, 142), seed, salt, it.tapeColor, unit)
    else if (tape === 'corners') {
      const tw = Math.max(w * 0.26, 48 * unit)
      const th = Math.max(h * 0.075, 22 * unit)
      drawTape(ctx, -w / 2 + tw * 0.28, -h / 2 + th * 0.2, tw, th, -38, seed, salt, it.tapeColor, unit)
      drawTape(ctx, w / 2 - tw * 0.28, -h / 2 + th * 0.2, tw, th, 38, seed, salt + 1, it.tapeColor, unit)
    }
    if (it.pin) drawPin(ctx, 0, -h / 2 + Math.max(10 * unit, h * 0.04), Math.max(34 * unit, w * 0.09), typeof it.pin === 'string' ? it.pin : look.accent)
  }

  // ── 元件 ────────────────────────────────────────────────────────

  // ── 第七版：抠像主体的样式（22 条 Vox / EarnEdits 参考片逐帧看出来的，笔记见 tmp-audit/_vox4/notes）──────────

  /** 元件的混合模式（blend）：黑底的火 / 烟 / 粒子素材用 screen 直接叠上去，白底线稿用 multiply，白圆 + difference = 圆里反相 */
  const BLENDS = {
    screen: 'screen',
    lighter: 'lighter',
    add: 'lighter',
    multiply: 'multiply',
    overlay: 'overlay',
    'soft-light': 'soft-light',
    softlight: 'soft-light',
    difference: 'difference',
    color: 'color',
    luminosity: 'luminosity'
  }
  const BLEND_KEYS = Object.keys(BLENDS)
  /**
   * 第几个字这会儿露没露出来：逐字打出按顺序（idx < limit）；乱序拼出（enter:"scramble"）按固定的随机名次，
   * 露出的字数一样多、但每次多亮的是随机的几个（MICHELIN GUIDE 从几个散字母拼齐那种）。
   */
  function charOn(it, idx, limit) {
    if (!(limit < Infinity)) return true
    if (it.enter !== 'scramble') return idx < limit
    let total = 0
    for (const line of plainLines(it.text)) total += [...line].length
    return rnd(31, idx, 191) * Math.max(1, total) < limit
  }

  /** 一镜里换底：这一刻是哪一张（cur）、换之前那张（prev）、换的动作走到几成（k）；还没换过返回 null */
  const BG_SWAP_SEC = { cut: 0, blocks: 0.27, ink: 0.9, sweep: 0.5, negative: 0.08, flash: 0.12 }
  function bgSwapAt(bg, t) {
    const list = bg && bg.swap
    if (!list || !list.length) return null
    let active = bg
    let prev = bg
    let cur = null
    for (const x of list) {
      if (x.at > t) break
      prev = active
      active = x
      cur = x
    }
    if (!cur) return null
    const dur = BG_SWAP_SEC[cur.fx] || 0
    return { prev, cur, fx: cur.fx, k: dur > 0 ? clamp01((t - cur.at) / dur) : 1 }
  }
  /** swap 这一刻显示哪张（cur）、上一张（prev）、换图动作走到几成（k，硬换永远 1） */
  function swapStateOf(it) {
    const sw = it.__swap
    if (!sw || !sw.length) return null
    const t = (Number(it.delay) || 0) + (it.__lt === undefined ? 99 : it.__lt)
    let cur = it.asset
    let prev = it.asset
    let at = -1
    for (const x of sw) {
      if (x.at > t) break
      prev = cur
      cur = x.asset
      at = x.at
    }
    const fx = it.__swapFx || 'cut'
    const dur = fx === 'flip' ? 0.32 : fx === 'pop' ? 0.18 : 0
    return { cur, prev, fx, k: at >= 0 && dur > 0 ? clamp01((t - at) / dur) : 1 }
  }
  /** fade:"bottom" / true（下沿 35%）/ { bottom, top, left, right }（每边渐隐占物件的几成） */
  function fadeSpecOf(f) {
    if (!f) return null
    if (f === true || f === 'bottom') return { bottom: 0.35 }
    if (f === 'top' || f === 'left' || f === 'right') return { [f]: 0.35 }
    if (f === 'all') return { bottom: 0.25, top: 0.25, left: 0.25, right: 0.25 }
    if (typeof f !== 'object') return null
    const o = {}
    for (const k of ['bottom', 'top', 'left', 'right']) if (Number(f[k]) > 0) o[k] = clamp(Number(f[k]), 0.02, 1)
    return Object.keys(o).length ? o : null
  }
  /**
   * 圆框（破框）：照片只画在圆里，圆线描一圈；popOut:"top" 时把抠像（__front，和照片一样大的透明 PNG）在圆心以上那半再画一次，
   * 盖在圆线上面 —— 人的头和肩膀伸出圆框（Supreme 那条）。popOut:"all" 整个人都盖在圆线上，只有背景被圆裁掉。没有抠像就只是圆框照片。
   */
  function drawCircleFrame(e, it, src, w, h, x, y, unit) {
    const { ctx, look } = e
    const pop = it.popOut === 'all' ? 'all' : it.popOut === 'top' || it.popOut === true ? 'top' : ''
    const front = pop && it.__front ? e.img(it.__front) : null
    const r = (Math.min(w, h) / 2) * (Number(it.circle) > 0 ? clamp(Number(it.circle), 0.3, 1.2) : pop ? 0.96 : 1)
    // 破框时圆贴着照片下沿（身体在圆里、头伸出上沿）；不破框就在正中
    const cy = pop ? h / 2 - r : 0
    const ringC = colorOf(it.ring, look, look.ink)
    const lw = Math.max(1, (Number(it.ringWidth) > 0 ? Number(it.ringWidth) : 3) * unit)
    ctx.save()
    ctx.translate(x, y)
    if ((it.shadow === undefined ? 0.45 : it.shadow) > 0.004) {
      ctx.save()
      ctx.shadowColor = rgba('#000000', 0.28)
      ctx.shadowBlur = r * 0.18
      ctx.shadowOffsetX = r * 0.06
      ctx.shadowOffsetY = r * 0.08
      ctx.fillStyle = it.plate || look.paper
      ctx.beginPath()
      ctx.arc(0, cy, r, 0, TAU)
      ctx.fill()
      ctx.restore()
    }
    ctx.save()
    ctx.beginPath()
    ctx.arc(0, cy, r, 0, TAU)
    ctx.clip()
    if (it.plate) {
      ctx.fillStyle = it.plate
      ctx.fillRect(-w, -h, w * 2, h * 2)
    }
    if (src) ctx.drawImage(src, -w / 2, -h / 2, w, h)
    ctx.restore()
    if (it.ring !== false) {
      ctx.strokeStyle = ringC
      ctx.lineWidth = lw
      ctx.beginPath()
      ctx.arc(0, cy, r, 0, TAU)
      ctx.stroke()
    }
    if (front) {
      ctx.save()
      if (pop === 'top') {
        ctx.beginPath()
        ctx.rect(-w * 2, -h * 3, w * 4, h * 3 + cy)
        ctx.clip()
      }
      ctx.drawImage(front, -w / 2, -h / 2, w, h)
      ctx.restore()
    }
    ctx.restore()
  }
  /** 齿孔邮票：米白纸 + 一圈半圆缺口，四角小字（brand 左上、caption 左下、value 右下竖排） */
  function drawStampFrame(e, it, src, w, h, x, y, unit) {
    const { ctx, look } = e
    const pad = Math.max(w, h) * 0.075
    const pr = Math.max(2, Math.min(w, h) * 0.022)
    const bw = w + pad * 2
    const bh = h + pad * 2
    ctx.save()
    ctx.translate(x, y)
    ctx.save()
    ctx.shadowColor = rgba('#000000', 0.3)
    ctx.shadowBlur = pad * 0.6
    ctx.shadowOffsetY = pad * 0.25
    ctx.fillStyle = rgba('#000000', 0.12)
    ctx.fillRect(-bw / 2 + pr, -bh / 2 + pr, bw - pr * 2, bh - pr * 2)
    ctx.restore()
    ctx.save()
    ctx.beginPath()
    ctx.rect(-bw / 2, -bh / 2, bw, bh)
    const step = pr * 2.7
    for (let px = -bw / 2 + step / 2; px < bw / 2; px += step) {
      for (const py of [-bh / 2, bh / 2]) {
        ctx.moveTo(px + pr, py)
        ctx.arc(px, py, pr, 0, TAU)
      }
    }
    for (let py = -bh / 2 + step / 2; py < bh / 2; py += step) {
      for (const px of [-bw / 2, bw / 2]) {
        ctx.moveTo(px + pr, py)
        ctx.arc(px, py, pr, 0, TAU)
      }
    }
    ctx.clip('evenodd')
    ctx.fillStyle = it.plate || '#f6f2e8'
    ctx.fillRect(-bw / 2, -bh / 2, bw, bh)
    ctx.restore()
    if (src) ctx.drawImage(src, -w / 2, -h / 2 + pad * 0.1, w, h * 0.92)
    const fs = Math.max(8, pad * 0.5)
    ctx.fillStyle = look.ink === '#f5f5f5' || lumOf(look.ink) > 0.6 ? '#1a1a1a' : look.ink
    ctx.textBaseline = 'middle'
    ctx.font = `700 ${fs.toFixed(1)}px "Arial","Microsoft YaHei",sans-serif`
    if (strOf(it.brand)) {
      ctx.textAlign = 'left'
      ctx.fillText(strOf(it.brand), -w / 2, -bh / 2 + pad * 0.55)
    }
    if (strOf(it.caption)) {
      ctx.textAlign = 'left'
      ctx.fillText(strOf(it.caption), -w / 2, bh / 2 - pad * 0.55)
    }
    if (strOf(it.value)) {
      ctx.save()
      ctx.translate(w / 2 + pad * 0.45, bh / 2 - pad * 1.2)
      ctx.rotate(-Math.PI / 2)
      ctx.textAlign = 'left'
      ctx.fillText(strOf(it.value), 0, 0)
      ctx.restore()
    }
    ctx.restore()
  }
  /**
   * 背景板（画在物件身后，跟着物件走）：
   * - contour 沿抠像轮廓一圈圈往外扩的同心环（巴菲特那条：红白剪纸环、边一直在轻轻扭）。colors 两三种颜色轮着，width 环宽（px@1080），wobble 扭多少，flow 往外流（催眠感）
   * - hole 背后撕开一个洞（高跟鞋那条：从锯齿多边形长成圆，物件比洞大、从洞里冲出来）。ring 洞口的颜色
   */
  function drawBackdrop(e, it, src, w, h, ck, unit) {
    const { ctx, W, H, look } = e
    const b = typeof it.backdrop === 'string' ? { kind: it.backdrop } : it.backdrop
    const lt = it.__lt === undefined ? 99 : it.__lt
    if (b.kind === 'hole') {
      const k = E.back(clamp01(it.__p === undefined ? 1 : it.__p), 1.6)
      const R = Math.max(w, h) * 0.5 * (Number(b.size) > 0 ? clamp(Number(b.size), 0.3, 2) : 0.82) * Math.max(0.02, k)
      const rough = 1 - clamp01(lt / 0.7)
      const n = 18
      const pts = []
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * TAU
        const jag = 1 + rough * 0.22 * rsym(e.seed || 0, (e.salt || 0) * 31 + i, 161) + 0.03 * rsym(e.seed || 0, (e.salt || 0) * 31 + i, 162)
        pts.push([Math.cos(a) * R * jag, Math.sin(a) * R * jag])
      }
      const path = (s) => {
        ctx.beginPath()
        pts.forEach(([px, py], i) => (i ? ctx.lineTo(px * s, py * s) : ctx.moveTo(px * s, py * s)))
        ctx.closePath()
      }
      ctx.save()
      path(1.08)
      ctx.fillStyle = colorOf(b.ring, look, look.accent2 || look.accent)
      ctx.fill()
      path(1)
      ctx.fillStyle = b.color || '#2c2c30'
      ctx.fill()
      ctx.strokeStyle = rgba('#9fd8ff', 0.6)
      ctx.lineWidth = Math.max(1, 3 * unit)
      path(0.97)
      ctx.stroke()
      ctx.restore()
      return
    }
    if (b.kind !== 'contour' || !e.kit) return
    const S = Math.min(W, H)
    const cell = Math.max(3, S / 200)
    const f = e.kit.field(ck, src, w, h, cell, W * 1.2, H * 1.2)
    if (!f) return
    const bw = Math.max(3, ((Number(b.width) > 0 ? Number(b.width) : 30) * unit) / cell)
    const cols = (Array.isArray(b.colors) && b.colors.length ? b.colors : [look.accent, look.paper]).map((c) => hex2rgb(colorOf(c, look, look.accent)))
    const wob = b.wobble === undefined ? 0.35 : clamp(Number(b.wobble) || 0, 0, 2)
    const flow = clamp(Number(b.flow) || 0, -3, 3)
    const g = f.img
    const gx = g.getContext('2d')
    if (!f.id) f.id = gx.createImageData(f.gw, f.gh)
    const px = f.id.data
    const nc = cols.length
    const tt = lt
    for (let j = 0; j < f.gh; j += 1) {
      for (let i = 0; i < f.gw; i += 1) {
        const o = j * f.gw + i
        const d = f.D[o]
        const n = d > 0.5 ? wob * bw * 0.32 * (Math.sin(i * 0.085 + tt * 1.7) + Math.sin(j * 0.07 - tt * 1.25 + i * 0.03)) : 0
        const q = (d + n - flow * tt * bw * 1.5) / bw
        const c = cols[((Math.floor(q) % nc) + nc) % nc]
        const p = o * 4
        px[p] = c[0]
        px[p + 1] = c[1]
        px[p + 2] = c[2]
        px[p + 3] = 255
      }
    }
    gx.putImageData(f.id, 0, 0)
    ctx.save()
    ctx.imageSmoothingEnabled = true
    ctx.drawImage(g, f.x0, f.y0, f.gw * f.cell, f.gh * f.cell)
    ctx.restore()
  }
  /**
   * 绕着物件转的 3D 轨道环（马斯克那条）：一个压扁的斜椭圆 + 一串发光小球，前半圈（离镜头近）画在物件上面、后半圈画在物件下面 ——
   * 物件的透明度就是遮挡关系，不用另外抠。front = 这一遍画前半圈还是后半圈。
   */
  function drawRing3d(ctx, it, w, h, front, look, unit) {
    const r = it.ring3d === true ? {} : it.ring3d
    const tilt = (clamp(Number(r.tilt) >= 0 ? Number(r.tilt) : 74, 0, 89) * Math.PI) / 180
    const roll = ((Number.isFinite(Number(r.roll)) ? Number(r.roll) : -8) * Math.PI) / 180
    const rx = w * (Number(r.rx) > 0 ? clamp(Number(r.rx), 0.2, 2) : 0.66)
    const ry = rx * Math.cos(tilt)
    const cy = h * (Number.isFinite(Number(r.y)) ? Number(r.y) : 0.1)
    const color = colorOf(r.color, look, look.accent)
    const lw = Math.max(1, (Number(r.width) > 0 ? Number(r.width) : 4) * unit)
    const t = it.__lt === undefined ? 0 : it.__lt
    const spin = (((Number.isFinite(Number(r.speed)) ? Number(r.speed) : 30) * Math.PI) / 180) * t
    // 进场时环从后面绕出来：前 0.4 秒线一段段长全
    const grow = clamp01(t / 0.45)
    const pt = (a) => {
      const px = rx * Math.cos(a)
      const py = ry * Math.sin(a)
      return [px * Math.cos(roll) - py * Math.sin(roll), cy + px * Math.sin(roll) + py * Math.cos(roll)]
    }
    ctx.save()
    ctx.strokeStyle = color
    ctx.lineWidth = lw
    ctx.lineCap = 'round'
    ctx.shadowColor = rgba(color, 0.7)
    ctx.shadowBlur = lw * 2.5
    ctx.beginPath()
    const N = 120
    let pen = false
    for (let i = 0; i <= N * grow; i += 1) {
      const a = (i / N) * TAU + Math.PI
      const isFront = Math.sin(a) > 0
      if (isFront === front) {
        const [px, py] = pt(a)
        if (pen) ctx.lineTo(px, py)
        else ctx.moveTo(px, py)
        pen = true
      } else pen = false
    }
    ctx.stroke()
    const n = clamp(Math.round(Number.isFinite(Number(r.count)) ? Number(r.count) : 7), 0, 24)
    const br = ((Number(r.ball) > 0 ? Number(r.ball) : 30) * unit) / 2
    ctx.fillStyle = color
    ctx.shadowBlur = br * 1.4
    for (let k = 0; k < n; k += 1) {
      const a = (k / n) * TAU + spin
      const s = Math.sin(a)
      if (s > 0 !== front || k / n > grow) continue
      const [px, py] = pt(a)
      ctx.beginPath()
      ctx.arc(px, py, br * (0.78 + 0.3 * s), 0, TAU)
      ctx.fill()
    }
    ctx.restore()
  }
  /** 单边轮廓光（Sam Altman 那条）：物件涂成一个颜色、往光那边挪一点、糊开，垫在物件下面 —— 只在背光那一侧露出一圈光 */
  function drawRim(e, it, src, w, h, ck, unit) {
    const { ctx, look } = e
    const r = it.rim === true ? {} : typeof it.rim === 'string' ? { color: it.rim } : it.rim
    const color = colorOf(r.color, look, '#3aa0ff')
    const S = Math.min(e.W, e.H)
    const dx = (Number.isFinite(Number(r.x)) ? Number(r.x) : 0.008) * S
    const dy = (Number.isFinite(Number(r.y)) ? Number(r.y) : -0.006) * S
    const tint = e.kit.tint(ck, src, w, h, color)
    if (!tint) return
    ctx.save()
    ctx.globalAlpha *= clamp(Number(r.alpha) > 0 ? Number(r.alpha) : 0.95, 0, 1)
    ctx.filter = `blur(${((Number(r.blur) > 0 ? Number(r.blur) : 6) * unit).toFixed(1)}px)`
    ctx.drawImage(tint, -w / 2 + dx, -h / 2 + dy, w, h)
    ctx.filter = 'none'
    ctx.drawImage(tint, -w / 2 + dx * 0.45, -h / 2 + dy * 0.45, w, h)
    ctx.restore()
  }
  /**
   * 劈成两半（金币那条）：沿过中心的一条斜线裁成两块，从两边滑进来、停在留一道缝的位置。
   * split:{ angle 度（默认 65）, gap 缝宽（物件宽的比例，默认 0.04）, at 第几秒开始合（元件内，默认 0）, sec 合多久（默认 0.6）, break:true 反过来裂开 }
   */
  function drawSplit(e, it, src, w, h, lt) {
    const { ctx, W, H } = e
    const s = it.split === true ? {} : it.split
    const a = ((Number.isFinite(Number(s.angle)) ? Number(s.angle) : 65) * Math.PI) / 180
    const gap = (Number.isFinite(Number(s.gap)) ? clamp(Number(s.gap), 0, 0.5) : 0.04) * w
    const at = Number(s.at) > 0 ? Number(s.at) : 0
    const sec = Number(s.sec) > 0 ? clamp(Number(s.sec), 0.1, 3) : 0.6
    let k = E.out(clamp01((lt - at) / sec))
    if (s.break) k = 1 - E.in(clamp01((lt - at) / sec))
    const travel = Math.max(W, H) * 0.75
    const nx = -Math.sin(a)
    const ny = Math.cos(a)
    const L = Math.max(w, h) * 3
    for (const side of [-1, 1]) {
      const off = side * (gap / 2 + (1 - k) * travel)
      ctx.save()
      ctx.translate(nx * off, ny * off)
      ctx.beginPath()
      // 这一半：线的一侧（法向 side 那边）
      const dx = Math.cos(a) * L
      const dy = Math.sin(a) * L
      ctx.moveTo(-dx, -dy)
      ctx.lineTo(dx, dy)
      ctx.lineTo(dx + nx * side * L, dy + ny * side * L)
      ctx.lineTo(-dx + nx * side * L, -dy + ny * side * L)
      ctx.closePath()
      ctx.clip()
      ctx.drawImage(src, -w / 2, -h / 2, w, h)
      ctx.restore()
    }
  }
  /**
   * 排线揭示（高跟鞋那条）：物件上盖满白色手绘斜排线（只画在物件里面），从 dir 那一头一段段擦掉，露出本色；
   * 排线每 1/12 秒重抖一次（手绘的 boil）。scribble:{ color, angle 度, density, at, sec, dir: up / down / left / right }
   */
  function drawScribble(e, it, src, w, h, lt, unit) {
    const { ctx } = e
    const s = it.scribble === true ? {} : it.scribble
    const at = Number(s.at) > 0 ? Number(s.at) : 0.1
    const sec = Number(s.sec) > 0 ? clamp(Number(s.sec), 0.1, 4) : 0.9
    const erased = clamp01((lt - at) / sec)
    if (erased >= 1 || !e.kit) return
    const buf = e.kit.scratch('scribble', w, h)
    const bx = buf.getContext('2d')
    bx.setTransform(1, 0, 0, 1, 0, 0)
    bx.globalCompositeOperation = 'source-over'
    bx.clearRect(0, 0, buf.width, buf.height)
    const a = ((Number.isFinite(Number(s.angle)) ? Number(s.angle) : -30) * Math.PI) / 180
    const gap = Math.max(3, (Math.min(w, h) * 0.03) / clamp(Number(s.density) > 0 ? Number(s.density) : 1, 0.3, 3))
    const step = Math.floor(lt * 12)
    const L = Math.hypot(w, h)
    const n = Math.ceil(L / gap)
    const dir = s.dir === 'down' || s.dir === 'left' || s.dir === 'right' ? s.dir : 'up'
    bx.translate(buf.width / 2, buf.height / 2)
    bx.strokeStyle = s.color || '#ffffff'
    bx.globalAlpha = 0.78
    bx.lineWidth = Math.max(1, 1.8 * unit)
    bx.lineCap = 'round'
    const sd = e.seed || 0
    for (let k = 0; k < n; k += 1) {
      const off = -L / 2 + k * gap
      const ox = -Math.sin(a) * off
      const oy = Math.cos(a) * off
      // 擦掉的顺序按排线落在画面上的位置（up = 从下往上擦）
      const u = dir === 'up' ? 1 - (oy + L / 2) / L : dir === 'down' ? (oy + L / 2) / L : dir === 'left' ? 1 - (ox + L / 2) / L : (ox + L / 2) / L
      if (u < erased) continue
      const j = rsym(sd, step * 977 + k, 171) * gap * 0.35
      const bend = rsym(sd, step * 977 + k, 172) * gap * 1.2
      bx.beginPath()
      bx.moveTo(ox + Math.cos(a) * -L * 0.6 + j, oy + Math.sin(a) * -L * 0.6)
      bx.quadraticCurveTo(ox - Math.sin(a) * bend, oy + Math.cos(a) * bend, ox + Math.cos(a) * L * 0.6 - j, oy + Math.sin(a) * L * 0.6)
      bx.stroke()
    }
    bx.setTransform(1, 0, 0, 1, 0, 0)
    bx.globalAlpha = 1
    bx.globalCompositeOperation = 'destination-in'
    bx.drawImage(src, 0, 0, buf.width, buf.height)
    bx.globalCompositeOperation = 'source-over'
    ctx.drawImage(buf, -w / 2, -h / 2, w, h)
  }

  const COMPS = {
    title: {
      name: '粗描边立体字',
      desc: '饱和填充 + 内细白描边 + 外深色描边 + 实心立体厚度 + 倾斜，整块持续放大。| 分行',
      draw(e) {
        const { ctx, W, H, look, it } = e
        const ml = markLines(it.text)
        const lines = ml.map((l) => l.text)
        if (!lines.length) return
        const m = titleMetrics(it, lines.join(''))
        const faceKey = TITLE_FACES[it.face] ? it.face : 'block'
        const face = TITLE_FACES[faceKey]
        const weight = face.weight || look.display
        // 留 8% 边距，描边和立体厚度（实心底块是块的那一圈）往外占的也算进去（以前只量字本身，「加油站排长队」描边出了血）
        const size = fitText(ctx, lines, H * (it.size || 0.085), W * 0.84, weight, m.outer + m.depth + m.pad * 2, face.family)
        // 这一镜的底在字那里多亮（plan 里按底的种类 / 颜色估的；照片底 = null）
        const tone = typeof it.__tone === 'number' ? it.__tone : null
        /**
         * 实心底块：浅底上用深色块（墨色），深底上用强调色块（红块 / 黄块，「2024」那种）——
         * 黑卡上再垫一块深棕色等于没垫（实测复古纸本档的「真正的秘密是」）。字用和块对比够的颜色。
         */
        let plate = ''
        if (face.box) {
          if (it.plate) plate = it.plate
          else if (tone !== null && tone < 0.35) plate = [look.accent2, look.accent].find((c) => c && Math.abs(lumOf(c) - tone) >= 0.22) || '#f4f1ea'
          else plate = lumOf(look.ink) < 0.5 ? look.ink : '#141414'
        }
        // 没有粗描边的字型按底挑字色（粗描边立体字有深色外描边兜着，照配色档的来）
        const fill =
          it.color ||
          (face.box
            ? lumOf(plate) > 0.55
              ? '#141414'
              : '#ffffff'
            : face.stroke
              ? look.titleFill
              : tone === null
                ? // 照片底：细字用白字（参考片里照片上的字几乎都是白的），配色档的颜色太浅的除外
                lumOf(look.titleFill) > 0.82
                  ? look.titleFill
                  : '#ffffff'
                : readableOn(tone, [look.titleFill, look.ink, look.paper, '#ffffff', '#141414']))
        const inner = it.stroke || look.titleInner
        const outer = it.stroke2 || look.titleOuter
        ctx.font = `${weight} ${size.toFixed(1)}px ${face.family}`
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        const align = it.align === 'left' ? 'left' : it.align === 'right' ? 'right' : 'center'
        const lead = (it.lead || 1.02) * size
        const x = W * (it.x === undefined ? 0.5 : it.x)
        const top = H * (it.y === undefined ? 0.2 : it.y) - ((lines.length - 1) * lead) / 2
        const limit = it.__chars === undefined ? Infinity : it.__chars
        const glyphs = []
        const rows = []
        let shown = 0
        lines.forEach((line, i) => {
          const lay = layoutChars(ctx, line, x, align)
          rows.push({ lay, y: top + i * lead })
          for (const g of lay) {
            if (charOn(it, shown, limit)) glyphs.push([g[0], g[1], top + i * lead])
            shown += 1
          }
        })
        if (!glyphs.length) return
        // 已经露出来的那些字占的外框（实心底块跟着它长、照片底上的压暗按它铺）
        let bx0 = Infinity
        let bx1 = -Infinity
        let by0 = Infinity
        let by1 = -Infinity
        {
          let seen = 0
          for (const row of rows) {
            let rx1 = -Infinity
            for (const [ch, gx] of row.lay) {
              if (seen >= limit) break
              rx1 = gx + ctx.measureText(ch).width
              seen += 1
            }
            if (rx1 === -Infinity) continue
            bx0 = Math.min(bx0, row.lay[0][1])
            bx1 = Math.max(bx1, rx1)
            by0 = Math.min(by0, row.y - size * 0.5)
            by1 = Math.max(by1, row.y + size * 0.5)
          }
        }
        /**
         * 照片底上的细字（没有粗描边的字型）：字后面先铺一团很软的压暗，再写字 ——
         * 实测满版场景里衬线的「一九七四年」压在会场照片上几乎读不出来。scrim:false 关掉。
         */
        if (!face.stroke && !face.box && tone === null && it.scrim !== false && bx1 > bx0) {
          const rw = (bx1 - bx0) / 2 + size * 0.9
          const rh = (by1 - by0) / 2 + size * 0.6
          ctx.save()
          ctx.translate((bx0 + bx1) / 2, (by0 + by1) / 2)
          ctx.scale(1, rh / rw)
          const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, rw)
          sg.addColorStop(0, rgba('#000000', 0.46))
          sg.addColorStop(0.6, rgba('#000000', 0.26))
          sg.addColorStop(1, rgba('#000000', 0))
          ctx.fillStyle = sg
          ctx.beginPath()
          ctx.arc(0, 0, rw, 0, TAU)
          ctx.fill()
          ctx.restore()
        }
        if (face.box) {
          /**
           * 实心底块：块跟着已经露出来的字长（逐词 / 打字时块一截一截变长，像「IT CREATES IT」那块），
           * 块画在荧光笔和字的下面。border:true 时块里再描一圈虚线框。
           */
          if (bx1 > bx0) {
            const px = size * m.pad
            const py = size * m.pad * 0.55
            ctx.save()
            ctx.shadowColor = rgba('#000000', 0.38)
            ctx.shadowBlur = size * 0.18
            ctx.shadowOffsetY = size * 0.06
            ctx.fillStyle = plate
            rr(ctx, bx0 - px, by0 - py, bx1 - bx0 + px * 2, by1 - by0 + py * 2, size * 0.2)
            ctx.fill()
            ctx.restore()
            if (it.border) {
              const inset = size * 0.14
              ctx.save()
              ctx.strokeStyle = typeof it.border === 'string' ? it.border : rgba(lumOf(plate) > 0.55 ? '#141414' : '#ffffff', 0.85)
              ctx.lineWidth = Math.max(1, size * 0.04)
              ctx.setLineDash([size * 0.12, size * 0.09])
              rr(ctx, bx0 - px + inset, by0 - py + inset, bx1 - bx0 + (px - inset) * 2, by1 - by0 + (py - inset) * 2, size * 0.12)
              ctx.stroke()
              ctx.restore()
            }
          }
        }
        // 行内标记：荧光笔画在立体厚度下面（字压在色带上），删除线画在字上面
        const spans = ml.some((l) => l.marks.length) ? markSpans(ctx, ml, rows, limit) : []
        const hls = spans.filter((s) => s.kind === 'hl')
        const strikes = spans.filter((s) => s.kind === 'strike')
        const pm = it.__mark === undefined ? 1 : it.__mark
        if (hls.length) {
          // 色带要比字大一圈：粗描边 + 立体厚度会把小一号的色带整个盖住（实测只露出右边一小块，看着像贴歪了的方块）
          const f = sweep(hls, pm)
          hls.forEach((sp, k) => drawMarker(ctx, sp, f[k], size, it.markColor || look.marker || look.accent2, -0.5, 0.66, size * 0.22))
        }
        /**
         * 分层画（每一层把所有字画完再画下一层 —— 逐字画的话后一个字的外描边会啃掉前一个字的填充）：
         * ① 立体厚度：外描边的形状，压暗，沿阴影方向一层层叠成实心的块（「立体字」的立体在这里，不靠描边粗）；
         * ② 外描边（深色）；③ 内描边（细，和填充同色时跳过 —— 同色描边只会把字加粗、把笔画缝糊上）；④ 填充。
         * 以前的阴影偏移 0.03 个字号，比外描边往外长的 0.085 还小，整个藏在描边底下，等于没有立体感。
         */
        if (!face.stroke) {
          /**
           * 别的字型：一层软投影（让字从底上浮起来）+ 可选的细描边 + 填充。没有粗描边、没有立体厚度 ——
           * 手写 / 衬线 / 打字机加了粗描边就不是那个字了。手写 strokeWidth / depth 时照样画（按 block 的画法太重，这里只描一圈）。
           */
          ctx.lineJoin = 'round'
          if (face.outline) {
            // 空心描边：只描一圈（字号的 3.5%），进场头 2 帧还是实心的（像打字时先亮一下再变空）
            const solid = it.__lt !== undefined && it.__lt < 2 / 15
            ctx.strokeStyle = fill
            ctx.lineWidth = Math.max(1, size * (Number(it.strokeWidth) > 0 ? clamp(Number(it.strokeWidth), 0.01, 0.12) : 0.035))
            ctx.fillStyle = fill
            for (const [ch, gx, gy] of glyphs) {
              if (solid) ctx.fillText(ch, gx, gy)
              else ctx.strokeText(ch, gx, gy)
            }
            if (strikes.length) {
              const f = sweep(strikes, pm)
              strikes.forEach((sp, k) => drawStrike(ctx, sp, f[k], size, it.strikeColor || look.strike || look.accent))
            }
            return
          }
          // 压在照片上（底多亮说不准）：投影加重、再描一圈细边，不然细字在花的底上读不出来
          const onPhoto = tone === null && !face.box
          const shadowA = face.box ? 0 : Math.max(face.shadow || 0, onPhoto ? 0.6 : 0)
          const outline = m.outer > 0.001 ? m.outer : onPhoto ? 0.035 : 0
          if (shadowA > 0) {
            ctx.save()
            ctx.shadowColor = rgba('#000000', shadowA)
            ctx.shadowBlur = size * (onPhoto ? 0.14 : 0.1)
            ctx.shadowOffsetY = size * 0.045
            ctx.fillStyle = fill
            for (const [ch, gx, gy] of glyphs) ctx.fillText(ch, gx, gy)
            ctx.restore()
          }
          if (outline > 0.001) {
            ctx.strokeStyle = it.stroke2 || (lumOf(fill) > 0.55 ? rgba('#000000', 0.55) : rgba('#ffffff', 0.6))
            ctx.lineWidth = size * outline
            for (const [ch, gx, gy] of glyphs) ctx.strokeText(ch, gx, gy)
          }
          ctx.fillStyle = fill
          for (const [ch, gx, gy] of glyphs) ctx.fillText(ch, gx, gy)
          if (strikes.length) {
            const f = sweep(strikes, pm)
            strikes.forEach((sp, k) => drawStrike(ctx, sp, f[k], size, it.strikeColor || look.strike || look.accent))
          }
          return
        }
        const dirX = it.shadowX === undefined ? 0.03 : Number(it.shadowX) || 0
        const dirY = it.shadowY === undefined ? 0.035 : Number(it.shadowY) || 0
        const dirLen = Math.hypot(dirX, dirY) || 1
        const depthPx = size * m.depth
        ctx.lineJoin = 'round'
        ctx.lineWidth = size * m.outer
        if (depthPx > 0.5) {
          const steps = Math.max(1, Math.min(10, Math.ceil(depthPx / 1.5)))
          // 最底下那层带一点软影子，让字从底上「浮」起来
          ctx.save()
          ctx.shadowColor = rgba('#000000', 0.35)
          ctx.shadowBlur = size * 0.08
          ctx.fillStyle = ctx.strokeStyle = mix(outer, '#000000', 0.5)
          for (const [ch, gx, gy] of glyphs) {
            const ox = (dirX / dirLen) * depthPx
            const oy = (dirY / dirLen) * depthPx
            ctx.strokeText(ch, gx + ox, gy + oy)
            ctx.fillText(ch, gx + ox, gy + oy)
          }
          ctx.restore()
          ctx.fillStyle = ctx.strokeStyle = mix(outer, '#000000', 0.42)
          for (let s = steps - 1; s >= 1; s -= 1) {
            const ox = ((dirX / dirLen) * depthPx * s) / steps
            const oy = ((dirY / dirLen) * depthPx * s) / steps
            for (const [ch, gx, gy] of glyphs) {
              ctx.strokeText(ch, gx + ox, gy + oy)
              ctx.fillText(ch, gx + ox, gy + oy)
            }
          }
        }
        ctx.strokeStyle = outer
        ctx.lineWidth = size * m.outer
        for (const [ch, gx, gy] of glyphs) ctx.strokeText(ch, gx, gy)
        if (m.inner > 0.001 && String(inner).toLowerCase() !== String(fill).toLowerCase()) {
          ctx.strokeStyle = inner
          ctx.lineWidth = size * m.inner
          for (const [ch, gx, gy] of glyphs) ctx.strokeText(ch, gx, gy)
        }
        ctx.fillStyle = fill
        for (const [ch, gx, gy] of glyphs) ctx.fillText(ch, gx, gy)
        if (strikes.length) {
          const f = sweep(strikes, pm)
          strikes.forEach((sp, k) => drawStrike(ctx, sp, f[k], size, it.strikeColor || look.strike || look.accent))
        }
      }
    },
    tiles: {
      name: '方块数字',
      desc: '每个字一块白色圆角方块、块里一个描边字（2026 那种），一块一块弹出来',
      draw(e) {
        const { ctx, W, H, look, it } = e
        const chars = [...String(it.text || '')]
        if (!chars.length) return
        // 方块比字还宽（1.26 倍）又带 1.1 倍间距：n 个字占 1.39×n 个字号，按这个反推才不出血
        const want = H * (it.size || 0.07)
        const size = Math.min(want, (W * 0.84) / Math.max(1, chars.length * 1.39))
        const cell = size * 1.26
        const gap = cell * 1.1
        const x0 = W * (it.x === undefined ? 0.5 : it.x) - ((chars.length - 1) * gap) / 2
        const y = H * (it.y === undefined ? 0.42 : it.y)
        // 实测 2 帧一个（2026 四块用了 6 帧出齐）
        const stagger = it.stagger === undefined ? 1 / 15 : Math.max(0, Number(it.stagger) || 0)
        const lt = it.__lt === undefined ? 99 : it.__lt
        ctx.font = `900 ${size.toFixed(1)}px "Arial Black","Microsoft YaHei",sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        chars.forEach((ch, i) => {
          const q = clamp01((lt - i * stagger) / 0.12)
          if (q <= 0) return
          const s = E.back(q, 2.2)
          const cx = x0 + i * gap
          ctx.save()
          ctx.translate(cx, y)
          ctx.scale(s, s)
          ctx.fillStyle = rgba('#000000', 0.3)
          rr(ctx, -cell / 2 + cell * 0.05, -cell / 2 + cell * 0.06, cell, cell, cell * 0.2)
          ctx.fill()
          ctx.fillStyle = it.plate || look.paper
          rr(ctx, -cell / 2, -cell / 2, cell, cell, cell * 0.2)
          ctx.fill()
          ctx.lineJoin = 'round'
          ctx.strokeStyle = it.stroke || mix(it.color || look.accent2, '#000000', 0.55)
          ctx.lineWidth = size * 0.1
          ctx.strokeText(ch, 0, 0)
          ctx.fillStyle = it.color || look.accent2
          ctx.fillText(ch, 0, 0)
          ctx.restore()
        })
      }
    },
    sign: {
      name: '手写签名',
      desc: '斜体连写的一行，从左到右「写」出来（渐进裁剪）',
      draw(e) {
        const { ctx, W, H, look, it } = e
        const text = String(it.text || '')
        if (!text) return
        const size = H * (it.size || 0.045)
        const x = W * (it.x === undefined ? 0.5 : it.x)
        const y = H * (it.y === undefined ? 0.52 : it.y)
        ctx.font = `italic 600 ${size.toFixed(1)}px "Segoe Script","Brush Script MT","Microsoft YaHei",cursive`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        const w = ctx.measureText(text).width
        // 「写」= 从左往右露出来（第一版写到哪还点一个笔尖高光，出图一看像个逗号，删了）
        const p = clamp01(it.__p === undefined ? 1 : it.__p)
        ctx.save()
        ctx.beginPath()
        ctx.rect(x - w / 2 - size * 0.2, y - size, (w + size * 0.4) * p, size * 2)
        ctx.clip()
        ctx.fillStyle = it.color || look.ink
        ctx.fillText(text, x, y)
        ctx.restore()
      }
    },
    sticker: {
      name: '物件贴纸',
      desc: '一张抠好的物件图（或程序卡片）摆在底上，带接触椭圆投影，可自转；frame:"print" 是照片卡（白边 + 投影，实景照片抠不了时用）',
      draw(e) {
        const { ctx, W, H, look, it, seed } = e
        // 第七版：同一个位置换图（swap）—— 硬换 / 弹一下 / 像硬币一样翻过去换成背面
        const sw = swapStateOf(it)
        const key = sw ? (sw.fx === 'flip' && sw.k < 0.5 ? sw.prev : sw.cur) : it.asset
        const img = e.img(key)
        const { w, h } = stickerSize(it, W, H, img)
        const x = W * (it.x === undefined ? 0.5 : it.x)
        const y = H * (it.y === undefined ? 0.45 : it.y)
        const shadow = it.shadow === undefined ? 0.45 : it.shadow
        const unit = e.unit || Math.min(W, H) / 1080
        const salt = e.salt || 0
        const lt = it.__lt === undefined ? 99 : it.__lt
        const ck = `${key}|${it.__treat || 'none'}`
        /**
         * 画面源：视频贴纸的调色 / 抠像逐帧做（图片的挂载时做好了），边缘融进底（fade）在这之上再做一张渐隐。
         */
        let src = img
        if (src && e.kit && e.kit.isVideo && e.kit.isVideo(src) && it.__treat && it.__treat !== 'none') src = e.kit.live(ck, src, w, h, it.__treat) || src
        const fade = fadeSpecOf(it.fade)
        if (src && fade && e.kit) src = e.kit.faded(`${ck}|${it.__treat}`, src, w, h, fade) || src
        if (sw && sw.fx !== 'cut' && sw.k < 1) {
          ctx.save()
          ctx.translate(x, y)
          if (sw.fx === 'flip') {
            // 绕竖轴翻：宽度按 cos 收、转到侧面那一刻换图；转离光源时变暗
            const c = Math.cos(Math.PI * sw.k)
            ctx.scale(Math.max(0.02, Math.abs(c)), 1)
            ctx.filter = `brightness(${(0.5 + 0.5 * Math.abs(c)).toFixed(3)})`
          } else {
            const s = 1 + 0.08 * Math.sin(Math.PI * sw.k)
            ctx.scale(s, s)
          }
          ctx.translate(-x, -y)
        }
        const done = () => {
          if (sw && sw.fx !== 'cut' && sw.k < 1) ctx.restore()
        }
        if (it.frame === 'circle') {
          drawCircleFrame(e, it, src, w, h, x, y, unit)
          done()
          return
        }
        if (it.frame === 'stamp') {
          drawStampFrame(e, it, src, w, h, x, y, unit)
          done()
          return
        }
        if (it.frame === 'print') {
          // 照片卡：实景照片按颜色抠不了，就当一张冲印照片贴上去 —— 白边 + 往右下的软投影，比一块光秃秃的方图像这个风格
          const pad = Math.max(2, w * 0.035)
          ctx.save()
          ctx.translate(x, y)
          // 卷角：两个下角往上翘，角下的影子更深（MGKit.collage 的 curl）
          if (shadow > 0.004 && it.curl !== false) curlShadow(ctx, 0, 0, w + pad * 2, h + pad * 2, W)
          if (shadow > 0.004) {
            ctx.shadowColor = rgba('#000000', Math.min(0.6, shadow * 0.8))
            ctx.shadowBlur = W * 0.02
            ctx.shadowOffsetX = W * 0.006
            ctx.shadowOffsetY = W * 0.012
          }
          ctx.fillStyle = it.plate || '#fbfaf6'
          rr(ctx, -w / 2 - pad, -h / 2 - pad, w + pad * 2, h + pad * 2, pad * 0.35)
          ctx.fill()
          ctx.shadowColor = 'rgba(0,0,0,0)'
          ctx.shadowBlur = 0
          ctx.shadowOffsetX = 0
          ctx.shadowOffsetY = 0
          if (img) ctx.drawImage(img, -w / 2, -h / 2, w, h)
          else {
            ctx.fillStyle = rgba(look.ink, 0.25)
            ctx.fillRect(-w / 2, -h / 2, w, h)
          }
          stickOn(ctx, it, w + pad * 2, h + pad * 2, seed, salt, unit, look)
          ctx.restore()
          done()
          return
        }
        /**
         * 第七版：抠像主体身后 / 身上的几层（都按物件自己的坐标画，跟着它进场、漂、出场）：
         * 背景板 backdrop（沿轮廓扩出去的同心环 / 背后撕开的洞）→ 轨道环后半圈 → 倒影 → 轮廓光 → 物件 → 排线 → 轨道环前半圈。
         */
        ctx.save()
        ctx.translate(x, y)
        if (it.backdrop && src) drawBackdrop(e, it, src, w, h, ck, unit)
        if (it.ring3d) drawRing3d(ctx, it, w, h, false, look, unit)
        if (it.mirror && src && e.kit) {
          const mo = it.mirror === true ? {} : it.mirror
          const mir = e.kit.mirror(ck, src, w, h, Number(mo.alpha) > 0 ? Number(mo.alpha) : 0.32, Number(mo.fade) > 0 ? Number(mo.fade) : 0.4)
          if (mir) {
            ctx.save()
            ctx.filter = `blur(${(Math.min(W, H) * 0.004).toFixed(1)}px)`
            ctx.drawImage(mir, -w / 2, h / 2 + h * (Number(mo.gap) || 0), w, h)
            ctx.restore()
          }
        }
        if (it.rim && src && e.kit) drawRim(e, it, src, w, h, ck, unit)
        ctx.restore()
        /**
         * 白色模切边：沿抠好的透明边往外扩一圈白（像剪下来的贴纸），下面压一层往右下偏的硬影。
         * 只有半透明的软影子（alpha < 160）不描边，不然影子也长出一圈白（见 mount 里 kit.cut）。
         */
        const cutPx = (Number(it.__cut) || 0) * unit
        const cut = cutPx > 0.5 && src && e.kit && typeof e.kit.cut === 'function' ? e.kit.cut(ck, src, w, h, cutPx) : null
        const body = () => {
          if (src && it.split) drawSplit(e, it, src, w, h, lt)
          else if (src) ctx.drawImage(src, -w / 2, -h / 2, w, h)
          if (it.scribble && src) drawScribble(e, it, src, w, h, lt, unit)
        }
        if (cut) {
          ctx.save()
          ctx.translate(x, y)
          if (shadow > 0.004) {
            ctx.save()
            ctx.globalAlpha *= clamp(shadow * 0.5, 0.08, 0.4)
            ctx.drawImage(cut.black, -w / 2 - cut.pad + W * 0.007, -h / 2 - cut.pad + W * 0.012)
            ctx.restore()
          }
          if (it.cutColor && e.kit) {
            // 描边换颜色（米色、橙色……）：白边那张按颜色涂一遍
            ctx.drawImage(e.kit.tint(`${ck}|cut${cutPx}`, cut.white, cut.white.width, cut.white.height, colorOf(it.cutColor, look, '#ffffff')), -w / 2 - cut.pad, -h / 2 - cut.pad)
          } else ctx.drawImage(cut.white, -w / 2 - cut.pad, -h / 2 - cut.pad)
          body()
          if (it.ring3d) drawRing3d(ctx, it, w, h, true, look, unit)
          stickOn(ctx, it, w, h, seed, salt, unit, look)
          ctx.restore()
          done()
          return
        }
        // 接触投影：贴在物件底下的一个压扁椭圆（不是偏移的硬影）—— 物件才像「落在」底上（倒影 / 融进底的不加）
        if (shadow > 0.004 && !it.mirror && !(fade && fade.bottom > 0)) {
          ctx.save()
          ctx.translate(x, y + h * 0.46)
          ctx.scale(1, 0.22)
          const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, w * 0.55)
          rg.addColorStop(0, rgba('#000000', shadow))
          rg.addColorStop(1, rgba('#000000', 0))
          ctx.fillStyle = rg
          ctx.beginPath()
          ctx.arc(0, 0, w * 0.55, 0, TAU)
          ctx.fill()
          ctx.restore()
        }
        ctx.save()
        ctx.translate(x, y)
        if (it.stroke) {
          ctx.strokeStyle = it.stroke
          ctx.lineWidth = Math.max(1, W * 0.008)
          rr(ctx, -w / 2, -h / 2, w, h, w * 0.03)
          ctx.stroke()
        }
        if (src) {
          body()
          if (it.ring3d) drawRing3d(ctx, it, w, h, true, look, unit)
        } else {
          // 没给素材也要有东西：一张中性卡片（mount 里会 warn 一次）
          ctx.fillStyle = look.paper
          rr(ctx, -w / 2, -h / 2, w, h, w * 0.04)
          ctx.fill()
          ctx.fillStyle = rgba(look.ink, 0.25)
          rr(ctx, -w * 0.36, -h * 0.34, w * 0.72, h * 0.44, w * 0.02)
          ctx.fill()
        }
        stickOn(ctx, it, w, h, seed, salt, unit, look)
        ctx.restore()
        done()
      }
    },
    label: {
      name: '标签卡',
      desc: '圆角色卡 + 白边 + 内细网格，上面压白字（SAME INTERACTION 那种）',
      draw(e) {
        const { ctx, W, H, look, it } = e
        const ml = markLines(it.text)
        const lines = ml.map((l) => l.text)
        // 没写 w：卡片按字的真宽 + 两边留白（以前一律 0.62 个画面宽，四个字也是一大块）
        const w = labelW(it, W, H)
        // 字要装进卡片里（不是装进画面里）：按卡片宽收
        const size = fitText(ctx, lines, H * (it.size || 0.05), w * 0.88, '900')
        const h = Math.max(size * 2.2, lines.length * size * 1.25 + size * 0.9)
        const x = W * (it.x === undefined ? 0.5 : it.x)
        const y = H * (it.y === undefined ? 0.35 : it.y)
        const border = w * 0.022
        ctx.save()
        ctx.translate(x, y)
        ctx.fillStyle = rgba('#000000', 0.3)
        rr(ctx, -w / 2 + border, -h / 2 + border * 1.2, w, h, w * 0.05)
        ctx.fill()
        ctx.fillStyle = it.plate || '#ffffff'
        rr(ctx, -w / 2 - border, -h / 2 - border, w + border * 2, h + border * 2, w * 0.06)
        ctx.fill()
        ctx.fillStyle = it.color || look.accent
        rr(ctx, -w / 2, -h / 2, w, h, w * 0.05)
        ctx.fill()
        // 内网格：这个风格的标签卡都有一层很细的格纹
        ctx.save()
        rr(ctx, -w / 2, -h / 2, w, h, w * 0.05)
        ctx.clip()
        ctx.strokeStyle = rgba('#ffffff', 0.12)
        ctx.lineWidth = 1
        const step = w / 18
        ctx.beginPath()
        for (let gx = -w / 2; gx < w / 2; gx += step) {
          ctx.moveTo(gx, -h / 2)
          ctx.lineTo(gx, h / 2)
        }
        for (let gy = -h / 2; gy < h / 2; gy += step) {
          ctx.moveTo(-w / 2, gy)
          ctx.lineTo(w / 2, gy)
        }
        ctx.stroke()
        ctx.restore()
        ctx.font = `900 ${size.toFixed(1)}px "Arial Black","Microsoft YaHei",sans-serif`
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        const lead = size * 1.25
        const top = -((lines.length - 1) * lead) / 2
        const limit = it.__chars === undefined ? Infinity : it.__chars
        const glyphs = []
        const rows = []
        let shown = 0
        lines.forEach((line, i) => {
          const lay = layoutChars(ctx, line, 0, 'center')
          rows.push({ lay, y: top + i * lead })
          for (const g of lay) {
            if (charOn(it, shown, limit)) glyphs.push([g[0], g[1], top + i * lead])
            shown += 1
          }
        })
        // 行内标记：卡片上的荧光笔是一条浅色带，划过的字换成深色（白字压在黄带上读不出来）
        const spans = ml.some((l) => l.marks.length) ? markSpans(ctx, ml, rows, limit) : []
        const pm = it.__mark === undefined ? 1 : it.__mark
        const lit = markedGlyphs(ctx, spans, pm, size, it.markColor || look.marker || look.accent2, -0.5, 0.56, size * 0.1)
        ctx.lineJoin = 'round'
        ctx.strokeStyle = rgba('#000000', 0.45)
        ctx.lineWidth = size * 0.14
        for (const [ch, gx, gy] of glyphs) if (!lit(gx, gy)) ctx.strokeText(ch, gx, gy)
        for (const [ch, gx, gy] of glyphs) {
          ctx.fillStyle = lit(gx, gy) ? it.markInk || '#141414' : it.ink || '#ffffff'
          ctx.fillText(ch, gx, gy)
        }
        strikeSpans(ctx, spans, pm, size, it.strikeColor || look.strike || look.accent)
        ctx.restore()
      }
    },
    band: {
      name: '底衬条',
      desc: '一条实色条 + 条上的字，从一侧长出来',
      draw(e) {
        const { ctx, W, H, look, it } = e
        // 没写 w：按条上的字的真宽（以前一律 0.56 个画面宽）
        const w = bandW(it, W, H)
        const h = H * (it.size || 0.055)
        // x 是左边沿；align:"center" 时 x 是中心（make_reel_scene 的大画布排版按中心摆）
        const x = it.align === 'center' ? W * (it.x === undefined ? 0.5 : it.x) - w / 2 : W * (it.x === undefined ? 0.14 : it.x)
        const y = H * (it.y === undefined ? 0.74 : it.y)
        const p = clamp01(it.__p === undefined ? 1 : it.__p)
        const plate = it.color || look.ink
        /**
         * 条上的字色：配色档的纸色和条色拉得开就用纸色；拉不开（深红 / 奢品暗金这种深色档，条是浅色、纸色也是浅色）换深 / 浅字 ——
         * 以前一律纸色，深红档的白条上是白字，真机里「锐龙翻身」整条读不出来。
         */
        const plateLum = lumOf(plate)
        const textInk = it.ink || (Math.abs(lumOf(look.paper) - plateLum) > 0.35 ? look.paper : plateLum > 0.5 ? '#141414' : '#fbfaf6')
        ctx.fillStyle = plate
        ctx.fillRect(x, y - h / 2, w * p, h)
        // 衬条是一行：| 当空格；行内标记照认
        const ml = markLines(String(it.text || '').replace(/\|/g, ' ')).slice(0, 1)
        const text = ml.length ? ml[0].text : ''
        if (text && p > 0.5) {
          // 条上的字不能比条长，否则被裁成半个字
          const size = fitText(ctx, [text], h * 0.6, w * 0.9, '800')
          ctx.font = `800 ${size.toFixed(1)}px "Microsoft YaHei","Segoe UI",sans-serif`
          ctx.textAlign = 'left'
          ctx.textBaseline = 'middle'
          ctx.save()
          ctx.beginPath()
          ctx.rect(x, y - h, w * p, h * 2)
          ctx.clip()
          const limit = it.__chars === undefined ? Infinity : it.__chars
          const lay = layoutChars(ctx, text, x + w / 2, 'center')
          const spans = ml[0].marks.length ? markSpans(ctx, ml, [{ lay, y }], limit) : []
          const pm = it.__mark === undefined ? 1 : it.__mark
          const lit = markedGlyphs(ctx, spans, pm, size, it.markColor || look.marker || look.accent2, -0.62, 0.62, size * 0.08)
          let shown = 0
          for (const [ch, gx] of lay) {
            if (charOn(it, shown, limit)) {
              ctx.fillStyle = lit(gx, y) ? it.markInk || '#141414' : textInk
              ctx.fillText(ch, gx, y)
            }
            shown += 1
          }
          // 深色衬条上深色删除线看不见：换强调色
          strikeSpans(ctx, spans, pm, size, it.strikeColor || (lumOf(it.color || look.ink) < 0.4 ? look.accent : look.strike || look.accent))
          ctx.restore()
        }
      }
    },
    cloud: {
      name: '前景云',
      desc: '画在所有东西上面的一团软云 / 纸片 —— 「前景遮住中景物件」靠它',
      draw(e) {
        const { ctx, W, H, it, seed } = e
        const n = Math.max(1, Math.round(it.count || 3))
        const w = W * (it.w || 0.7)
        const x = W * (it.x === undefined ? 0.5 : it.x)
        const y = H * (it.y === undefined ? 0.86 : it.y)
        const alpha = it.alpha === undefined ? 0.95 : it.alpha
        for (let i = 0; i < n; i += 1) {
          const cx = x + (rsym(seed, i, 11) * w) / 2
          const cy = y + rsym(seed, i, 12) * H * 0.04
          const r = w * (0.16 + 0.12 * rnd(seed, i, 13))
          const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r)
          rg.addColorStop(0, rgba(it.color || '#ffffff', alpha))
          rg.addColorStop(0.72, rgba(it.color || '#ffffff', alpha * 0.75))
          rg.addColorStop(1, rgba(it.color || '#ffffff', 0))
          ctx.fillStyle = rg
          ctx.beginPath()
          ctx.arc(cx, cy, r, 0, TAU)
          ctx.fill()
        }
      }
    }
  }
  // ── 第二版的元件：注释 / 数据 / 新闻卡 / 地图 / 粒子 / 小图标 ─────

  const MARK_STYLES = ['circle', 'underline', 'box', 'cross', 'corners', 'strike']
  /** 手绘圈注的笔画（px）：圈一圈多一点、首尾错开（手画的圈收不回原点）、略斜；下划线微弯；方框角上带点抖 */
  function markPath(style, b, lw, seed, salt) {
    const pts = []
    if (style === 'underline') {
      const x0 = b.x - b.w / 2 - lw
      const x1 = b.x + b.w / 2 + lw
      const y = b.y + b.h / 2 + lw * 1.2
      for (let i = 0; i <= 20; i += 1) {
        const u = i / 20
        pts.push([lerp(x0, x1, u), y - Math.sin(u * Math.PI) * lw * 0.6 + rsym(seed, salt * 50 + i, 151) * lw * 0.15 + u * lw * 0.8])
      }
      return pts
    }
    if (style === 'box') {
      const pad = lw * 1.5
      const x0 = b.x - b.w / 2 - pad
      const x1 = b.x + b.w / 2 + pad
      const y0 = b.y - b.h / 2 - pad
      const y1 = b.y + b.h / 2 + pad
      const j = (k) => rsym(seed, salt * 50 + k, 152) * lw * 0.8
      return [[x0 + j(1), y0 + j(2)], [x1 + j(3), y0 + j(4)], [x1 + j(5), y1 + j(6)], [x0 + j(7), y1 + j(8)], [x0 + j(9), y0 + j(10) + lw * 0.5], [x0 + (x1 - x0) * 0.14, y0 + j(11)]]
    }
    const rx = (b.w / 2) * 1.1 + lw * 1.5
    const ry = (b.h / 2) * 1.2 + lw * 1.5
    const tilt = ((-4 + 3 * rsym(seed, salt, 153)) * Math.PI) / 180
    const a0 = -Math.PI * 0.62
    const n = 56
    for (let i = 0; i <= n; i += 1) {
      const u = i / n
      const a = a0 + u * TAU * 1.1
      const r = 1 + 0.035 * Math.sin(3 * a + (seed % 7)) + (u - 0.5) * 0.06
      const ex = Math.cos(a) * rx * r
      const ey = Math.sin(a) * ry * r
      pts.push([b.x + ex * Math.cos(tilt) - ey * Math.sin(tilt), b.y + ex * Math.sin(tilt) + ey * Math.cos(tilt)])
    }
    return pts
  }

  /** 画好就不变的小画（印章）：按内容缓存一张离屏图 */
  const artCache = new Map()
  const STAMP_IMPACT = 0.22
  /** 印章（MGKit.collage.stamp 的画法）：双线框 + 粗字 + 印泥不匀的小洞和擦痕 */
  function stampArt(text, size, color, seed, salt) {
    const key = `stamp|${text}|${Math.round(size)}|${color}|${seed}|${salt}`
    if (artCache.has(key)) return artCache.get(key)
    if (typeof document === 'undefined' || !document.createElement) return null
    const c = document.createElement('canvas')
    const g0 = c.getContext && c.getContext('2d')
    if (!g0) return null
    const font = `900 ${size.toFixed(1)}px "Arial Black","Microsoft YaHei",sans-serif`
    g0.font = font
    const tw = g0.measureText(text).width
    const w = Math.ceil(tw + size * 1.1)
    const h = Math.ceil(size * 1.7)
    const m = Math.ceil(size * 0.15)
    c.width = w + m * 2
    c.height = h + m * 2
    const g = c.getContext('2d')
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, c.width, c.height)
    g.translate(c.width / 2, c.height / 2)
    g.strokeStyle = color
    g.fillStyle = color
    const lw = size * 0.11
    g.lineWidth = lw
    rr(g, -w / 2 + lw / 2, -h / 2 + lw / 2, w - lw, h - lw, size * 0.14)
    g.stroke()
    g.lineWidth = size * 0.035
    rr(g, -w / 2 + size * 0.19, -h / 2 + size * 0.19, w - size * 0.38, h - size * 0.38, size * 0.08)
    g.stroke()
    g.font = font
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(text, 0, size * 0.04)
    // 印泥不匀：一些小洞 + 几道擦痕（擦掉一点，destination-out）
    g.globalCompositeOperation = 'destination-out'
    const n = Math.round(((w * h) / (size * size)) * 16)
    for (let i = 0; i < n; i += 1) {
      const k = salt * 977 + i
      g.globalAlpha = 0.35 + 0.65 * rnd(seed, k, 164)
      g.beginPath()
      g.arc((rnd(seed, k, 161) - 0.5) * w, (rnd(seed, k, 162) - 0.5) * h, size * (0.008 + 0.03 * rnd(seed, k, 163) ** 2), 0, TAU)
      g.fill()
    }
    g.globalAlpha = 0.45
    g.lineWidth = size * 0.022
    for (let i = 0; i < 3; i += 1) {
      const k = salt * 977 + 500 + i
      const y = (rnd(seed, k, 165) - 0.5) * h
      g.beginPath()
      g.moveTo(-w / 2, y)
      g.lineTo(w / 2, y + (rnd(seed, k, 166) - 0.5) * size * 0.4)
      g.stroke()
    }
    g.globalAlpha = 1
    g.globalCompositeOperation = 'source-over'
    g.setTransform(1, 0, 0, 1, 0, 0)
    if (artCache.size > 200) artCache.clear()
    artCache.set(key, c)
    return c
  }

  const RAIN_KINDS = ['bills', 'coins', 'confetti', 'asset']
  /** Natural Earth 原数据里国界不符合中国标准画法的（中国、台湾、香港、澳门、印度）：和 MGKit.geo 同一份 */
  const MAP_NEEDS_STANDARD = new Set(['156', '158', '344', '446', '356'])
  /** 一张钞票（w 宽，比例 0.44）：$ 绿、¥ 红，其余灰绿；back = 翻到背面（暗一点） */
  function drawBill(ctx, w, symbol, back) {
    const h = w * 0.44
    const sym = symbol || '$'
    const face = sym === '¥' ? '#e7a3ab' : sym === '$' ? '#a8cf8e' : '#b9c7a8'
    const ink = sym === '¥' ? '#9c2f3f' : sym === '$' ? '#3d6b34' : '#4a5a40'
    ctx.fillStyle = back ? mix(face, '#000000', 0.12) : face
    rr(ctx, -w / 2, -h / 2, w, h, w * 0.02)
    ctx.fill()
    ctx.strokeStyle = ink
    ctx.lineWidth = Math.max(1, w * 0.018)
    rr(ctx, -w / 2 + w * 0.05, -h / 2 + w * 0.05, w - w * 0.1, h - w * 0.1, w * 0.015)
    ctx.stroke()
    ctx.fillStyle = rgba(ink, 0.22)
    ctx.beginPath()
    ctx.arc(0, 0, h * 0.3, 0, TAU)
    ctx.fill()
    ctx.fillStyle = ink
    ctx.font = `900 ${(h * 0.36).toFixed(1)}px "Arial Black","Microsoft YaHei",sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(sym, 0, h * 0.02)
    ctx.font = `900 ${(h * 0.2).toFixed(1)}px "Arial Black",sans-serif`
    ctx.fillText(sym, -w * 0.36, -h * 0.26)
    ctx.fillText(sym, w * 0.36, h * 0.26)
  }
  /** 一枚金币（d 直径）；back = 翻到背面 */
  function drawCoin(ctx, d, back, symbol) {
    const r = d / 2
    const rg = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r)
    rg.addColorStop(0, back ? '#f0cf6a' : '#ffe9a0')
    rg.addColorStop(1, back ? '#b98a12' : '#d9a520')
    ctx.fillStyle = rg
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, TAU)
    ctx.fill()
    ctx.strokeStyle = '#a87a0c'
    ctx.lineWidth = Math.max(1, r * 0.1)
    ctx.beginPath()
    ctx.arc(0, 0, r * 0.78, 0, TAU)
    ctx.stroke()
    ctx.fillStyle = '#9a6e08'
    ctx.font = `900 ${(r * 0.95).toFixed(1)}px "Arial Black","Microsoft YaHei",sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(symbol || '$', 0, r * 0.05)
  }
  /** 图标没加载上时的兜底：一个小人（头 + 肩） */
  function drawPerson(ctx, s, color) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(0, -s * 0.2, s * 0.2, 0, TAU)
    ctx.fill()
    rr(ctx, -s * 0.34, s * 0.05, s * 0.68, s * 0.42, s * 0.2)
    ctx.fill()
  }

  /** 新闻卡排版按内容缓存（排版和时间无关；一帧量一两百个字也不必每帧都量） */
  const docCache = new Map()
  function docLayoutOf(ctx, it, W, H, aspect) {
    const key = `${W}x${H}|${it.__key || ''}|${strOf(it.masthead)}|${strOf(it.date)}|${String(it.title || '')}|${String(it.body || '')}|${it.w}|${aspect}|${strOf(it.asset)}|${JSON.stringify(it.region || null)}`
    if (docCache.has(key)) return docCache.get(key)
    const L = docLayout(it, W, H, (s, font) => {
      ctx.font = font
      return ctx.measureText(s).width
    }, aspect)
    if (docCache.size > 100) docCache.clear()
    docCache.set(key, L)
    return L
  }

  /** 图表 / 新闻卡里压字的小工具：一行字（左 / 中 / 右对齐），font 用 DOC_SANS */
  function cardText(ctx, text, x, y, size, color, weight, align) {
    ctx.font = `${weight || 700} ${size.toFixed(1)}px ${DOC_SANS}`
    ctx.fillStyle = color
    ctx.textAlign = align || 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, x, y)
  }
  /** 图表卡的标题行：返回标题下面从哪开始画 */
  function chartTitle(ctx, it, b, pad, ink) {
    let top = b.y - b.h / 2 + pad
    const title = strOf(it.title)
    if (title) {
      const ts = fitText(ctx, [title], Math.min(b.h * 0.1, b.w * 0.06), b.w - pad * 2, '900')
      cardText(ctx, title, b.x - b.w / 2 + pad, top + ts * 0.5, ts, ink, 900, 'left')
      top += ts * 1.55
    }
    return top
  }
  const chartFmt = (it, v, data) =>
    fmtNumber(v, {
      zh: it.zh === undefined ? Math.max(...data.map((d) => Math.abs(d.value)), 0) >= 1e4 : !!it.zh,
      decimals: it.decimals !== undefined ? it.decimals : data.every((d) => Number.isInteger(d.value)) ? 0 : 1,
      prefix: strOf(it.prefix),
      suffix: strOf(it.suffix)
    })
  /** 多组数据的配色：第一组强调色，其余几种压得住的中性色；highlight 时只亮那一个 */
  const SERIES = ['#4f7cac', '#7a8f6a', '#c2a83e', '#8a6fb0', '#5c9ea0']

  // ── 第七版：UI 模拟（对话气泡 / 搜索框 / 通知 / 弹窗 / 窗口 / 按钮）──────────────────────────────

  const UI_KINDS = ['bubble', 'search', 'notify', 'alert', 'window', 'button']
  const UI_FONT = '"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif'
  /** 各种 UI 的大小：宽按 w（画面宽的比例），高按字数 / 行数；字号 size（画面高的比例，默认 0.026） */
  function uiLayout(it, W, H) {
    const kind = UI_KINDS.includes(it.ui) ? it.ui : 'bubble'
    const fs = H * (Number(it.size) > 0 ? clamp(Number(it.size), 0.01, 0.08) : 0.026)
    const lines = String(it.text || '').split('|').map((s) => s.trim())
    const defW = { bubble: 0, search: 0.78, notify: 0.86, alert: 0.64, window: 0.82, button: 0 }[kind]
    let w = Number(it.w) > 0 ? W * clamp(Number(it.w), 0.1, 1.2) : W * defW
    if (!w) {
      // 气泡 / 按钮按字宽收
      const widest = Math.max(...lines.map((l) => emWidth(l, UI_FONT, '700')), 2)
      w = Math.min(W * 0.86, widest * fs + fs * (kind === 'button' ? 2.6 : 2.2))
    }
    let h
    if (kind === 'bubble') h = lines.length * fs * 1.32 + fs * 1.5
    else if (kind === 'search') h = fs * 2.6
    else if (kind === 'button') h = fs * 2.4
    else if (kind === 'notify') h = fs * 4.4
    else if (kind === 'alert') h = fs * (2.6 + lines.length * 1.35 + 3)
    else h = Number(it.h) > 0 ? H * clamp(Number(it.h), 0.05, 1) : Math.max(fs * (3.4 + lines.length * 1.5), w * 0.42)
    return { kind, w, h, fs, lines }
  }

  Object.assign(COMPS, {
    ui: {
      name: 'UI 模拟',
      desc: 'bubble 对话气泡 / search 搜索框打网址 / notify 手机通知横幅 / alert 弹窗 / window 电脑窗口 / button 按钮（swap 换成另一种颜色和字）',
      draw(e) {
        const { ctx, W, H, look, it } = e
        const L = uiLayout(it, W, H)
        const { w, h, fs, lines } = L
        const x = W * (it.x === undefined ? 0.5 : it.x)
        const y = H * (it.y === undefined ? 0.45 : it.y)
        const unit = e.unit || Math.min(W, H) / 1080
        const lt = it.__lt === undefined ? 99 : it.__lt
        const limit = it.__chars === undefined ? Infinity : it.__chars
        const accent = colorOf(it.color, look, look.accent)
        // 一行字按已经露出来的字数截（打字 / 逐字），多行时前面的行先打完
        let left = limit
        const shownLines = lines.map((l) => {
          const arr = [...l]
          const n = Math.max(0, Math.min(arr.length, left))
          left -= arr.length
          return arr.slice(0, n).join('')
        })
        const typing = limit < Infinity && left < 0
        const card = (r, fill, sh) => {
          ctx.save()
          if (sh !== false) {
            ctx.shadowColor = rgba('#000000', 0.32)
            ctx.shadowBlur = fs * 0.9
            ctx.shadowOffsetY = fs * 0.25
          }
          ctx.fillStyle = fill
          rr(ctx, -w / 2, -h / 2, w, h, r)
          ctx.fill()
          ctx.restore()
        }
        ctx.save()
        ctx.translate(x, y)
        ctx.textBaseline = 'middle'
        if (L.kind === 'bubble') {
          // 对话气泡：白色圆角块 + 细黑边 + 一个尖角（tail 朝 left / right / bottom），字逐词 / 逐字出
          const tail = it.tail === 'right' || it.tail === 'bottom' || it.tail === 'none' ? it.tail : 'left'
          ctx.save()
          ctx.shadowColor = rgba('#000000', 0.25)
          ctx.shadowBlur = fs * 0.6
          ctx.shadowOffsetY = fs * 0.2
          ctx.fillStyle = it.plate || '#ffffff'
          rr(ctx, -w / 2, -h / 2, w, h, Math.min(h / 2, fs * 1.2))
          ctx.fill()
          if (tail !== 'none') {
            ctx.beginPath()
            const tx = tail === 'left' ? -w * 0.28 : tail === 'right' ? w * 0.28 : 0
            ctx.moveTo(tx - fs * 0.6, h / 2 - 1)
            ctx.lineTo(tx + (tail === 'left' ? -fs * 0.9 : tail === 'right' ? fs * 0.9 : 0), h / 2 + fs * 1.1)
            ctx.lineTo(tx + fs * 0.6, h / 2 - 1)
            ctx.closePath()
            ctx.fill()
          }
          ctx.restore()
          ctx.strokeStyle = rgba('#141414', 0.85)
          ctx.lineWidth = Math.max(1, 2 * unit)
          rr(ctx, -w / 2, -h / 2, w, h, Math.min(h / 2, fs * 1.2))
          ctx.stroke()
          ctx.fillStyle = it.ink || '#141414'
          ctx.font = `800 ${fs.toFixed(1)}px ${UI_FONT}`
          ctx.textAlign = 'center'
          shownLines.forEach((l, i) => ctx.fillText(l, 0, -((lines.length - 1) * fs * 1.32) / 2 + i * fs * 1.32))
        } else if (L.kind === 'search') {
          // 搜索框：白色胶囊 + 左边彩色 G + 右边话筒 / 相机，网址逐字打出、光标在闪
          card(h / 2, it.plate || '#ffffff')
          const gx = -w / 2 + h * 0.55
          const gr = h * 0.22
            ;['#4285f4', '#ea4335', '#fbbc05', '#34a853'].forEach((c, i) => {
              ctx.strokeStyle = c
              ctx.lineWidth = gr * 0.42
              ctx.beginPath()
              ctx.arc(gx, 0, gr, (i * TAU) / 4 + 0.3, ((i + 1) * TAU) / 4 + 0.15)
              ctx.stroke()
            })
          ctx.fillStyle = '#202124'
          ctx.font = `500 ${(fs * 0.92).toFixed(1)}px ${UI_FONT}`
          ctx.textAlign = 'left'
          const tx = gx + h * 0.55
          const text = shownLines.join(' ')
          ctx.fillText(text, tx, 0)
          const caretOn = typing || Math.floor(lt * 2.2) % 2 === 0
          if (caretOn) {
            ctx.fillStyle = '#1a73e8'
            ctx.fillRect(tx + ctx.measureText(text).width + fs * 0.08, -fs * 0.62, Math.max(1, 2 * unit), fs * 1.24)
          }
          ctx.fillStyle = '#4285f4'
          ctx.beginPath()
          ctx.arc(w / 2 - h * 0.9, 0, h * 0.12, 0, TAU)
          ctx.fill()
          ctx.strokeStyle = '#5f6368'
          ctx.lineWidth = Math.max(1, 2 * unit)
          rr(ctx, w / 2 - h * 0.55, -h * 0.16, h * 0.32, h * 0.32, h * 0.06)
          ctx.stroke()
        } else if (L.kind === 'notify') {
          // 手机通知横幅：半透明白底圆角、左边 App 图标（icon 首字 / 颜色）、粗体标题、一行字、右上「刚刚」
          card(fs * 1.1, rgba('#f7f7f7', 0.96))
          const s = h * 0.5
          ctx.fillStyle = accent
          rr(ctx, -w / 2 + fs * 0.8, -s / 2, s, s, s * 0.24)
          ctx.fill()
          ctx.fillStyle = '#ffffff'
          ctx.font = `900 ${(s * 0.5).toFixed(1)}px ${UI_FONT}`
          ctx.textAlign = 'center'
          ctx.fillText([...strOf(it.icon || it.title || 'A')][0], -w / 2 + fs * 0.8 + s / 2, 0)
          ctx.textAlign = 'left'
          const tx = -w / 2 + fs * 1.6 + s
          ctx.fillStyle = '#111111'
          ctx.font = `800 ${fs.toFixed(1)}px ${UI_FONT}`
          ctx.fillText(strOf(it.title) || 'Notification', tx, -fs * 0.62)
          ctx.font = `500 ${(fs * 0.9).toFixed(1)}px ${UI_FONT}`
          ctx.fillStyle = '#333333'
          ctx.fillText(shownLines.join(' '), tx, fs * 0.68)
          ctx.textAlign = 'right'
          ctx.fillStyle = '#8a8a8a'
          ctx.font = `500 ${(fs * 0.72).toFixed(1)}px ${UI_FONT}`
          ctx.fillText(strOf(it.time) || 'now', w / 2 - fs * 0.8, -fs * 0.62)
        } else if (L.kind === 'alert') {
          // 弹窗：iOS 样式（style:"win98" 灰底立体按钮 + 蓝色标题栏）
          const win98 = it.style === 'win98'
          card(win98 ? 0 : fs * 0.9, win98 ? '#c3c3c3' : rgba('#f4f4f6', 0.98))
          ctx.textAlign = 'center'
          let ty = -h / 2 + fs * 1.4
          if (win98) {
            const bar = fs * 1.5
            const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0)
            g.addColorStop(0, '#000a80')
            g.addColorStop(1, '#1084d0')
            ctx.fillStyle = g
            ctx.fillRect(-w / 2 + 3, -h / 2 + 3, w - 6, bar)
            ctx.fillStyle = '#ffffff'
            ctx.font = `700 ${(fs * 0.78).toFixed(1)}px ${UI_FONT}`
            ctx.textAlign = 'left'
            ctx.fillText(strOf(it.title) || 'Message', -w / 2 + fs * 0.6, -h / 2 + 3 + bar / 2)
            ctx.textAlign = 'center'
            ty = -h / 2 + bar + fs * 1.4
          } else {
            ctx.fillStyle = '#111111'
            ctx.font = `800 ${(fs * 1.05).toFixed(1)}px ${UI_FONT}`
            ctx.fillText(strOf(it.title) || 'Alert', 0, ty)
            ty += fs * 1.45
          }
          ctx.fillStyle = '#222222'
          ctx.font = `500 ${(fs * 0.9).toFixed(1)}px ${UI_FONT}`
          shownLines.forEach((l, i) => ctx.fillText(l, 0, ty + i * fs * 1.35))
          const btns = (Array.isArray(it.buttons) && it.buttons.length ? it.buttons : ['OK']).slice(0, 3).map(strOf)
          const by = h / 2 - fs * 1.4
          const bw2 = w / btns.length
          btns.forEach((b, i) => {
            const bx = -w / 2 + bw2 * (i + 0.5)
            if (win98) {
              ctx.fillStyle = '#dcdcdc'
              ctx.fillRect(bx - bw2 * 0.38, by - fs * 0.7, bw2 * 0.76, fs * 1.4)
              ctx.strokeStyle = '#7a7a7a'
              ctx.lineWidth = Math.max(1, 2 * unit)
              ctx.strokeRect(bx - bw2 * 0.38, by - fs * 0.7, bw2 * 0.76, fs * 1.4)
              ctx.fillStyle = '#111111'
            } else {
              ctx.strokeStyle = rgba('#000000', 0.12)
              ctx.lineWidth = Math.max(1, unit)
              ctx.beginPath()
              ctx.moveTo(-w / 2, by - fs * 1.2)
              ctx.lineTo(w / 2, by - fs * 1.2)
              ctx.stroke()
              ctx.fillStyle = i === btns.length - 1 && btns.length > 1 ? '#e5483f' : '#1a73e8'
            }
            ctx.font = `700 ${(fs * 0.9).toFixed(1)}px ${UI_FONT}`
            ctx.fillText(b, bx, by)
          })
        } else if (L.kind === 'window') {
          // 电脑窗口：标题栏 + 左上红黄绿三个点（style:"win" 右上三个按钮），窗里一行行字打出来
          const mac = it.style !== 'win'
          card(mac ? fs * 0.6 : fs * 0.15, it.plate || '#fbfbfb')
          const bar = fs * 1.6
          ctx.save()
          rr(ctx, -w / 2, -h / 2, w, h, mac ? fs * 0.6 : fs * 0.15)
          ctx.clip()
          ctx.fillStyle = mac ? '#e9e9eb' : '#2b579a'
          ctx.fillRect(-w / 2, -h / 2, w, bar)
          ctx.restore()
          if (mac) {
            ;['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => {
              ctx.fillStyle = c
              ctx.beginPath()
              ctx.arc(-w / 2 + fs * (0.9 + i * 0.85), -h / 2 + bar / 2, fs * 0.28, 0, TAU)
              ctx.fill()
            })
          }
          ctx.fillStyle = mac ? '#555555' : '#ffffff'
          ctx.font = `600 ${(fs * 0.72).toFixed(1)}px ${UI_FONT}`
          ctx.textAlign = 'center'
          ctx.fillText(strOf(it.title) || 'Window', 0, -h / 2 + bar / 2)
          ctx.fillStyle = it.ink || '#141414'
          ctx.font = `700 ${fs.toFixed(1)}px ${UI_FONT}`
          ctx.textAlign = 'left'
          shownLines.forEach((l, i) => ctx.fillText(l, -w / 2 + fs * 1.1, -h / 2 + bar + fs * 1.4 + i * fs * 1.5))
        } else {
          // 按钮：胶囊；swap:{ text, color, at, sec } 到点被另一种颜色从左往右填满，分界线两边各写各的字
          const sw = it.swap && typeof it.swap === 'object' && !Array.isArray(it.swap) ? it.swap : null
          const k = sw ? E.out(clamp01((lt - (Number(sw.at) || 0.6)) / (Number(sw.sec) > 0 ? Number(sw.sec) : 0.35))) : 0
          const c2 = sw ? colorOf(sw.color, look, look.accent2 || '#1a73e8') : accent
          card(h / 2, accent)
          ctx.font = `800 ${fs.toFixed(1)}px ${UI_FONT}`
          ctx.textAlign = 'center'
          const ink1 = lumOf(accent) > 0.55 ? '#141414' : '#ffffff'
          ctx.fillStyle = it.ink || ink1
          ctx.fillText(shownLines.join(' '), 0, 0)
          if (k > 0) {
            ctx.save()
            ctx.beginPath()
            rr(ctx, -w / 2, -h / 2, w * k, h, h / 2)
            ctx.clip()
            ctx.fillStyle = c2
            ctx.fillRect(-w / 2, -h / 2, w, h)
            ctx.fillStyle = lumOf(c2) > 0.55 ? '#141414' : '#ffffff'
            ctx.fillText(strOf(sw.text) || shownLines.join(' '), 0, 0)
            ctx.restore()
          }
        }
        ctx.restore()
      }
    },
    mark: {
      name: '手绘圈注',
      desc: '手画的圈 / 下划线 / 方框 / 叉，一笔画出来（to: 圈住这一镜的第几个元件，从 0 数）',
      draw(e) {
        const { ctx, W, H, look, it, seed } = e
        const p = clamp01(it.__p === undefined ? 1 : it.__p)
        if (p <= 0) return
        const b = markGeom(it, W, H)
        const unit = e.unit || Math.min(W, H) / 1080
        const lw = Math.max(2, (Number(it.width) > 0 ? Number(it.width) : 9) * unit)
        const style = MARK_STYLES.includes(it.style) ? it.style : 'circle'
        ctx.save()
        ctx.strokeStyle = it.color || look.accent
        ctx.lineWidth = lw
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        if (style === 'cross') {
          strokePart(ctx, [[b.x - b.w / 2, b.y - b.h / 2], [b.x + b.w / 2, b.y + b.h / 2]], clamp01(p * 2))
          if (p > 0.5) strokePart(ctx, [[b.x + b.w / 2, b.y - b.h / 2], [b.x - b.w / 2, b.y + b.h / 2]], clamp01(p * 2 - 1))
        } else if (style === 'corners') {
          // 第七版：L 形角标（高跟鞋那条框住靴子 / 马镫）：左上 + 右下两个角（four:true 四个角），细线、一下长出来
          ctx.lineWidth = Math.max(1.5, lw * 0.4)
          ctx.lineCap = 'square'
          const L = Math.min(b.w, b.h) * 0.24 * E.out(p)
          const x0 = b.x - b.w / 2
          const x1 = b.x + b.w / 2
          const y0 = b.y - b.h / 2
          const y1 = b.y + b.h / 2
          const corners = [[x0, y0, 1, 1], [x1, y1, -1, -1]]
          if (it.four) corners.push([x1, y0, -1, 1], [x0, y1, 1, -1])
          ctx.beginPath()
          for (const [cx, cy, sx, sy] of corners) {
            ctx.moveTo(cx + sx * L, cy)
            ctx.lineTo(cx, cy)
            ctx.lineTo(cx, cy + sy * L)
          }
          ctx.stroke()
        } else if (style === 'strike') {
          // 第七版：划掉（打字机字打完一道红线从左往右划过）
          strokePart(ctx, [[b.x - b.w / 2 - lw, b.y + lw * 0.2], [b.x + b.w / 2 + lw, b.y - lw * 0.3]], p)
        } else strokePart(ctx, markPath(style, b, lw, seed, e.salt || 0), p)
        ctx.restore()
      }
    },
    arrow: {
      name: '箭头',
      desc: '从 A 画到 B 的手绘箭头（from / to：元件序号或 { x, y }），线先长出来、箭头在后半程弹出',
      draw(e) {
        const { ctx, W, H, look, it } = e
        const p = clamp01(it.__p === undefined ? 1 : it.__p)
        if (p <= 0) return
        const pts = arrowCurve(it, W, H)
        const unit = e.unit || Math.min(W, H) / 1080
        const lw = Math.max(2, (Number(it.width) > 0 ? Number(it.width) : 10) * unit)
        const color = it.color || look.accent
        let total = 0
        for (let i = 1; i < pts.length; i += 1) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
        const head = lw * 3.4
        ctx.save()
        ctx.strokeStyle = color
        ctx.fillStyle = color
        ctx.lineWidth = lw
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        // 头部占的那一截不画线（不然线头从箭头尖上戳出去）
        strokePart(ctx, pts, p * Math.max(0, 1 - (head * 0.55) / Math.max(1, total)))
        const k = clamp01((p - 0.55) / 0.45)
        if (k > 0) {
          const tip = pathAt(pts, p)
          const hs = head * E.back(k, 1.6)
          ctx.translate(tip.x, tip.y)
          ctx.rotate(tip.ang)
          ctx.beginPath()
          ctx.moveTo(lw * 0.6, 0)
          ctx.lineTo(-hs, -hs * 0.62)
          ctx.lineTo(-hs * 0.72, 0)
          ctx.lineTo(-hs, hs * 0.62)
          ctx.closePath()
          ctx.fill()
        }
        ctx.restore()
      }
    },
    stamp: {
      name: '印章',
      desc: '「砰」地砸下来的印章：从 2.1 倍砸到 1、落地回弹一下，双线框 + 印泥不匀（默认斜 -12°）',
      draw(e) {
        const { ctx, W, H, look, it, seed } = e
        const text = strOf(String(it.text || '').replace(/\|/g, ' '))
        if (!text) return
        const box = itemBox(it, W, H)
        const size = box.h / 1.7
        const lt = it.__lt === undefined ? 99 : it.__lt
        let s = 1
        let a = 1
        if (lt < STAMP_IMPACT) {
          const k = clamp01(lt / STAMP_IMPACT)
          s = lerp(2.1, 1, k ** 4)
          a = clamp01(k * 2.5)
        } else s = 1 + 0.035 * Math.sin(Math.PI * clamp01((lt - STAMP_IMPACT) / 0.16))
        const base = look.stamp || look.accent
        const sameAsCard = (() => {
          if (it.__bg !== 'card') return false
          const p = hex2rgb(base)
          const q = hex2rgb(look.accent)
          return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 90
        })()
        const color = it.color || (sameAsCard ? (lumOf(look.accent) > 0.55 ? '#1a1a1a' : '#ffffff') : base)
        const art = stampArt(text, size, color, seed, e.salt || 0)
        ctx.save()
        ctx.translate(box.x, box.y)
        ctx.scale(s, s)
        ctx.globalAlpha *= a * (it.alpha === undefined ? 0.92 : clamp01(Number(it.alpha)))
        // 浅色纸底上用正片叠底（像真盖在纸上）；纯色卡、照片、深色底上照常画（叠底会看不见）
        if (it.blend === 'multiply' || (it.blend === undefined && it.__bg === 'paper' && lumOf(look.bg) > 0.6)) ctx.globalCompositeOperation = 'multiply'
        if (art) ctx.drawImage(art, -art.width / 2, -art.height / 2)
        ctx.restore()
      }
    },
    counter: {
      name: '数字滚动',
      desc: '大数字从 from 滚到 value（「1.28 万亿」那种，中文大数自动换万 / 亿 / 万亿，滚动中单位和位数不变），粗描边立体字',
      draw(e) {
        const { ctx, W, H, look, it } = e
        const lt = it.__lt === undefined ? 99 : it.__lt
        const roll = Number(it.rollSec) > 0 ? Number(it.rollSec) : 1.2
        const from = Number(it.from) || 0
        const to = Number(it.value) || 0
        const k = E.out(clamp01((lt - 0.05) / roll))
        const final = counterText(it)
        const m = titleMetrics(it, final)
        // 字号按最终那一串定一次：滚动过程中字不忽大忽小
        const size = fitText(ctx, [final], H * (it.size || 0.1), W * 0.84, look.display, m.outer + m.depth)
        const color = it.color || (it.tone ? toneOf(to - from, it.conv) : undefined)
        COMPS.title.draw(
          Object.assign({}, e, {
            it: Object.assign({}, it, { text: counterText(it, lerp(from, to, k)), size: size / H, color, strokeWidth: m.outer, depth: m.depth, __chars: undefined, __mark: undefined })
          })
        )
      }
    },
    badge: {
      name: '涨跌徽章',
      desc: '圆角药丸 ▲ +3.20% / ▼ -1.10%：红涨绿跌（conv:"intl" 绿涨红跌），value 给涨跌幅',
      draw(e) {
        const { ctx, W, H, it } = e
        const text = badgeText(it)
        const size = H * (it.size || 0.04)
        const x = W * (it.x === undefined ? 0.5 : it.x)
        const y = H * (it.y === undefined ? 0.3 : it.y)
        ctx.font = `900 ${size.toFixed(1)}px "Arial Black","Microsoft YaHei",sans-serif`
        const w = ctx.measureText(text).width + size * 1.2
        const h = size * 1.75
        ctx.save()
        ctx.shadowColor = rgba('#000000', 0.3)
        ctx.shadowBlur = size * 0.4
        ctx.shadowOffsetY = size * 0.12
        ctx.fillStyle = it.color || toneOf(Number(it.value) || 0, it.conv)
        rr(ctx, x - w / 2, y - h / 2, w, h, h / 2)
        ctx.fill()
        ctx.restore()
        ctx.fillStyle = it.ink || '#ffffff'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(text, x, y + size * 0.04)
      }
    },
    bars: {
      name: '柱状图',
      desc: '纸卡上的柱状图，柱子一根根长出来、数值跟着滚（data: [数] 或 [{ label, value }]，highlight 只亮第几根）',
      draw(e) {
        const { ctx, W, H, look, it } = e
        const data = chartData(it)
        const b = chartBox(it, W, H)
        const lt = it.__lt === undefined ? 99 : it.__lt
        const paper = it.plate || look.paper
        const ink = inkOn(paper)
        paperCard(ctx, b.x, b.y, b.w, b.h, paper, b.w * 0.04, W)
        if (!data.length) return
        const pad = b.w * 0.06
        const top = chartTitle(ctx, it, b, pad, ink)
        const labelH = data.some((d) => d.label) ? b.h * 0.11 : b.h * 0.03
        const valueH = b.h * 0.1
        const bottom = b.y + b.h / 2 - pad * 0.7 - labelH
        const plotTop = top + valueH
        const n = data.length
        const slot = (b.w - pad * 2) / n
        const bw = slot * 0.62
        const maxV = Math.max(...data.map((d) => d.value), 0)
        const minV = Math.min(...data.map((d) => d.value), 0)
        const span = maxV - minV || 1
        const zeroY = bottom - ((0 - minV) / span) * (bottom - plotTop)
        ctx.strokeStyle = rgba(ink, 0.35)
        ctx.lineWidth = Math.max(1, W * 0.002)
        ctx.beginPath()
        ctx.moveTo(b.x - b.w / 2 + pad * 0.6, zeroY)
        ctx.lineTo(b.x + b.w / 2 - pad * 0.6, zeroY)
        ctx.stroke()
        const t0 = (Number(it.inSec) || 0.26) * 0.6
        const stagger = it.stagger === undefined ? 0.12 : Math.max(0, Number(it.stagger) || 0)
        const growSec = Number(it.growSec) > 0 ? Number(it.growSec) : 0.5
        const hi = Number.isInteger(Number(it.highlight)) && it.highlight !== undefined ? Number(it.highlight) : -1
        const base = it.color || look.accent
        const valueSize = Math.min(valueH * 0.72, slot * 0.3)
        const labelSize = Math.min(labelH * 0.55, slot * 0.28)
        data.forEach((d, i) => {
          const g = E.out(clamp01((lt - t0 - i * stagger) / growSec))
          if (g <= 0) return
          const cx = b.x - b.w / 2 + pad + slot * (i + 0.5)
          const hv = (d.value / span) * (bottom - plotTop) * g
          ctx.fillStyle = d.color || (hi >= 0 && i !== hi ? mix(base, paper, 0.55) : base)
          const hh = Math.abs(hv)
          if (hh > 0.5) {
            rr(ctx, cx - bw / 2, Math.min(zeroY, zeroY - hv), bw, hh, Math.min(bw * 0.12, hh / 2))
            ctx.fill()
          }
          const vy = d.value >= 0 ? zeroY - hv - valueSize * 0.75 : zeroY - hv + valueSize * 0.75
          cardText(ctx, chartFmt(it, d.value * g, data), cx, vy, valueSize, ink, 800)
          if (d.label) cardText(ctx, d.label, cx, bottom + labelH * 0.55, fitText(ctx, [d.label], labelSize, slot * 0.92, '600'), rgba(ink, 0.75), 600)
        })
      }
    },
    line: {
      name: '折线图',
      desc: '纸卡上的折线一笔画出来（笔尖带圆点，终点脉冲），线下铺一层渐变；颜色按涨跌（红涨绿跌）',
      draw(e) {
        const { ctx, W, H, look, it } = e
        const data = chartData(it)
        const b = chartBox(it, W, H)
        const lt = it.__lt === undefined ? 99 : it.__lt
        const paper = it.plate || look.paper
        const ink = inkOn(paper)
        paperCard(ctx, b.x, b.y, b.w, b.h, paper, b.w * 0.04, W)
        if (data.length < 2) return
        const pad = b.w * 0.06
        const top = chartTitle(ctx, it, b, pad, ink) + b.h * 0.06
        const labelH = data.some((d) => d.label) ? b.h * 0.1 : 0
        const left = b.x - b.w / 2 + pad
        const right = b.x + b.w / 2 - pad - b.w * 0.14
        const bottom = b.y + b.h / 2 - pad * 0.8 - labelH
        const vs = data.map((d) => d.value)
        let lo = Math.min(...vs)
        let hi = Math.max(...vs)
        const m = (hi - lo || Math.abs(hi) || 1) * 0.12
        lo -= m
        hi += m
        const pts = data.map((d, i) => [lerp(left, right, i / (data.length - 1)), bottom - ((d.value - lo) / (hi - lo)) * (bottom - top)])
        const color = it.color || toneOf(vs[vs.length - 1] - vs[0], it.conv)
        const lw = Math.max(2, W * 0.009)
        // 三条很淡的横格线
        ctx.strokeStyle = rgba(ink, 0.1)
        ctx.lineWidth = Math.max(1, W * 0.0015)
        ctx.beginPath()
        for (let k = 0; k <= 2; k += 1) {
          const gy = lerp(top, bottom, k / 2)
          ctx.moveTo(left, gy)
          ctx.lineTo(right, gy)
        }
        ctx.stroke()
        const t0 = (Number(it.inSec) || 0.26) * 0.6
        const drawSec = Number(it.drawSec) > 0 ? Number(it.drawSec) : 1.2
        const p0 = clamp01((lt - t0) / drawSec)
        const p = p0 * p0 * (3 - 2 * p0)
        if (p <= 0) return
        const tip = pathAt(pts, p)
        if (it.area !== false) {
          ctx.save()
          ctx.beginPath()
          ctx.rect(left - lw, top - lw, tip.x - left + lw, bottom - top + lw * 2)
          ctx.clip()
          const g = ctx.createLinearGradient(0, top, 0, bottom)
          g.addColorStop(0, rgba(color, 0.28))
          g.addColorStop(1, rgba(color, 0))
          ctx.fillStyle = g
          ctx.beginPath()
          ctx.moveTo(pts[0][0], bottom)
          for (const pt of pts) ctx.lineTo(pt[0], pt[1])
          ctx.lineTo(pts[pts.length - 1][0], bottom)
          ctx.closePath()
          ctx.fill()
          ctx.restore()
        }
        ctx.strokeStyle = color
        ctx.lineWidth = lw
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        strokePart(ctx, pts, p)
        // 终点：画完以后一圈圈往外扩的脉冲
        if (p0 >= 1) {
          const q = ((lt - t0 - drawSec) % 1.1) / 1.1
          ctx.strokeStyle = rgba(color, (1 - q) * 0.6)
          ctx.lineWidth = Math.max(1, lw * 0.5)
          ctx.beginPath()
          ctx.arc(tip.x, tip.y, lw * (1.3 + 3 * q), 0, TAU)
          ctx.stroke()
        }
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.arc(tip.x, tip.y, lw * 1.25, 0, TAU)
        ctx.fill()
        ctx.fillStyle = paper
        ctx.beginPath()
        ctx.arc(tip.x, tip.y, lw * 0.5, 0, TAU)
        ctx.fill()
        const vsz = Math.min(b.h * 0.085, b.w * 0.05)
        cardText(ctx, chartFmt(it, vs[0], data), pts[0][0], pts[0][1] - vsz * 1.1, vsz * 0.8, rgba(ink, 0.6), 700, 'left')
        if (p > 0.85) cardText(ctx, chartFmt(it, vs[vs.length - 1], data), tip.x + lw * 2, tip.y - vsz * 0.9, vsz, color, 900, 'left')
        if (labelH > 0) {
          const ls = labelH * 0.5
          const first = data[0].label
          const last = data[data.length - 1].label
          if (first) cardText(ctx, first, left, bottom + labelH * 0.6, ls, rgba(ink, 0.65), 600, 'left')
          if (last) cardText(ctx, last, right, bottom + labelH * 0.6, ls, rgba(ink, 0.65), 600, 'right')
        }
      }
    },
    compare: {
      name: '对比条',
      desc: '两三条横条比大小（A 对比 B），一条条从左长出来、数值跟着滚（data: [{ label, value }]）',
      draw(e) {
        const { ctx, W, H, look, it } = e
        const rows = chartData(it)
        const b = chartBox(it, W, H)
        const lt = it.__lt === undefined ? 99 : it.__lt
        const paper = it.plate || look.paper
        const ink = inkOn(paper)
        paperCard(ctx, b.x, b.y, b.w, b.h, paper, b.w * 0.04, W)
        if (!rows.length) return
        const pad = b.w * 0.06
        const top = chartTitle(ctx, it, b, pad, ink)
        const bottom = b.y + b.h / 2 - pad * 0.6
        const rowH = (bottom - top) / rows.length
        // 手机上要读得出：字给到行高的四成多（实测 0.36 在竖屏里太小）
        const size = Math.min(rowH * 0.44, b.w * 0.06)
        ctx.font = `800 ${size.toFixed(1)}px ${DOC_SANS}`
        const labelW = Math.min(b.w * 0.32, Math.max(...rows.map((r) => ctx.measureText(r.label || '').width)) + size * 0.6)
        const valueW = b.w * 0.2
        const x0 = b.x - b.w / 2 + pad + labelW
        const maxW = b.w - pad * 2 - labelW - valueW
        const maxV = Math.max(...rows.map((r) => Math.abs(r.value)), 1e-9)
        const t0 = (Number(it.inSec) || 0.26) * 0.6
        const hi = Number.isInteger(Number(it.highlight)) && it.highlight !== undefined ? Number(it.highlight) : -1
        rows.forEach((r, i) => {
          const g = E.out(clamp01((lt - t0 - i * 0.15) / 0.6))
          const cy = top + rowH * (i + 0.5)
          if (r.label) cardText(ctx, r.label, x0 - size * 0.4, cy, size, ink, 800, 'right')
          if (g <= 0) return
          const col = r.color || (hi >= 0 ? (i === hi ? it.color || look.accent : mix(ink, paper, 0.62)) : i === 0 ? it.color || look.accent : SERIES[(i - 1) % SERIES.length])
          const bw = Math.max(rowH * 0.1, (maxW * Math.abs(r.value)) / maxV) * g
          ctx.fillStyle = col
          rr(ctx, x0, cy - rowH * 0.25, bw, rowH * 0.5, rowH * 0.12)
          ctx.fill()
          cardText(ctx, chartFmt(it, r.value * g, rows), x0 + bw + size * 0.4, cy, size, ink, 900, 'left')
        })
      }
    },
    doc: {
      name: '新闻卡',
      desc: '一张纸质新闻 / 报告卡：刊头、日期、标题、截图（asset，screenshot_webpage 截的）、正文；==关键句== 荧光笔划过，镜头跟着推近那一句',
      draw(e) {
        const { ctx, W, H, look, it, seed } = e
        const img = strOf(it.asset) ? e.img(it.asset) : null
        const aspect = img && img.width > 0 && img.height > 0 ? img.height / img.width : it.__aspect
        const L = docLayoutOf(ctx, it, W, H, aspect)
        const x = W * (it.x === undefined ? 0.5 : it.x)
        const y = H * (it.y === undefined ? 0.45 : it.y)
        const paper = it.plate || '#fbfaf6'
        const ink = '#1d1d1f'
        const unit = e.unit || Math.min(W, H) / 1080
        const pm = it.__mark === undefined ? 1 : it.__mark
        const left = -L.inner / 2
        ctx.save()
        ctx.translate(x, y)
        if (it.curl !== false) curlShadow(ctx, 0, 0, L.w, L.h, W)
        paperCard(ctx, 0, 0, L.w, L.h, paper, L.w * 0.012, W)
        // 荧光笔按阅读顺序一段段划过（正文 / 标题里的 ==…== 和截图上的 region 算在一起）
        const spans = []
        for (const r of L.rows) {
          if (r.kind === 'img' && it.region && typeof it.region === 'object') {
            const g = it.region
            const rx = clamp(Number(g.x) || 0, 0, 1)
            const ry = clamp(Number(g.y) || 0, 0, 1)
            const rw = clamp(Number(g.w) || 0.5, 0.02, 1)
            const rh = clamp(Number(g.h) || 0.12, 0.02, 1)
            spans.push({ kind: 'hl', region: true, x0: left + rx * L.inner, x1: left + (rx + rw) * L.inner, y: r.y - r.h / 2 + (ry + rh / 2) * r.h, hh: rh * r.h, size: rh * r.h })
          }
          if (!r.cells) continue
          ctx.font = r.font
          let cx = left
          let cur = null
          r.xs = []
          for (const [ch, k] of r.cells) {
            const cw = ctx.measureText(ch).width
            r.xs.push(cx)
            if (k && cur && cur.kind === k) cur.x1 = cx + cw
            else if (k) {
              cur = { kind: k, x0: cx, x1: cx + cw, y: r.y, size: r.size }
              spans.push(cur)
            } else cur = null
            cx += cw
          }
        }
        const hls = spans.filter((s) => s.kind === 'hl')
        const f = sweep(hls, pm)
        const marker = it.markColor || '#f6e05e'
        hls.forEach((sp, k) => {
          if (sp.region) return
          drawMarker(ctx, sp, f[k], sp.size, marker, -0.5, 0.6, sp.size * 0.08)
        })
        for (const r of L.rows) {
          if (r.kind === 'mast') {
            ctx.font = `900 ${r.size.toFixed(1)}px ${DOC_SERIF}`
            ctx.fillStyle = ink
            ctx.textAlign = 'left'
            ctx.textBaseline = 'middle'
            ctx.fillText(r.text, left, r.y)
          } else if (r.kind === 'rule') {
            ctx.fillStyle = ink
            ctx.fillRect(left, r.y - L.w * 0.003, L.inner, L.w * 0.004)
            ctx.fillRect(left, r.y + L.w * 0.005, L.inner, Math.max(1, L.w * 0.0013))
          } else if (r.kind === 'date') {
            cardText(ctx, r.text, left, r.y, r.size, '#77736b', 600, 'left')
          } else if (r.kind === 'img') {
            if (img) ctx.drawImage(img, left, r.y - r.h / 2, r.w, r.h)
            else {
              ctx.fillStyle = '#e4e0d6'
              ctx.fillRect(left, r.y - r.h / 2, r.w, r.h)
            }
            ctx.strokeStyle = rgba(ink, 0.15)
            ctx.lineWidth = Math.max(1, W * 0.0015)
            ctx.strokeRect(left, r.y - r.h / 2, r.w, r.h)
          } else if (r.cells) {
            ctx.font = r.font
            ctx.fillStyle = r.kind === 'title' ? ink : '#3a3834'
            ctx.textAlign = 'left'
            ctx.textBaseline = 'middle'
            r.cells.forEach(([ch], j) => ctx.fillText(ch, r.xs[j], r.y))
          }
        }
        // 截图上的荧光笔：叠在图上（正片叠底，图里的字透得出来）
        hls.forEach((sp, k) => {
          if (!sp.region || f[k] <= 0) return
          ctx.save()
          ctx.globalCompositeOperation = 'multiply'
          drawMarker(ctx, { x0: sp.x0, x1: sp.x1, y: sp.y }, f[k], sp.hh, marker, -0.55, 0.55, sp.hh * 0.1)
          ctx.restore()
        })
        const ss = spans.filter((s) => s.kind === 'strike')
        const fs = sweep(ss, pm)
        ss.forEach((sp, k) => drawStrike(ctx, sp, fs[k], sp.size, it.strikeColor || '#d62828'))
        stickOn(ctx, it, L.w, L.h, seed, e.salt || 0, unit, look)
        ctx.restore()
      }
    },
    rain: {
      name: '撒钱 / 金币雨',
      desc: '钞票 / 金币 / 彩纸 / 一张素材从画面上方撒下来（每张自己飘、翻、转，同一个种子永远同一场雨）；默认在遮挡层',
      draw(e) {
        const { ctx, W, H, look, it, seed } = e
        const what = RAIN_KINDS.includes(it.what) ? it.what : strOf(it.asset) ? 'asset' : 'bills'
        // 默认别太密太大：实测 18 张、一张 0.2 个画面宽，把小图标和大字全盖住了
        const n = clamp(Math.round(Number(it.count) || (what === 'confetti' ? 60 : what === 'coins' ? 20 : 14)), 1, 150)
        const lt = it.__lt === undefined ? 0 : it.__lt
        const fall = Number(it.fallSec) > 0 ? Number(it.fallSec) : what === 'coins' ? 1.4 : 2.2
        const spread = it.spread !== undefined && Number(it.spread) >= 0 ? Number(it.spread) : 0.9
        const unitW = W * (Number(it.size) > 0 ? Number(it.size) : what === 'coins' ? 0.08 : what === 'confetti' ? 0.024 : 0.15)
        const img = what === 'asset' ? e.img(it.asset) : null
        const salt = e.salt || 0
        const cx = W * (it.x === undefined ? 0.5 : Number(it.x))
        const span = W * (it.w === undefined ? 1.1 : Number(it.w))
        const palette = [look.accent, look.accent2, '#ffffff', look.bg2, '#4f7cac']
        for (let i = 0; i < n; i += 1) {
          const r = (k) => rnd(seed, salt * 1009 + i, 170 + k)
          const depth = 0.65 + 0.7 * r(1)
          const dur = fall / (0.75 + 0.5 * depth)
          const born = r(2) * spread
          if (lt < born) continue
          let u = lt - born
          if (it.loop === true) u %= dur
          if (u > dur) continue
          const q = u / dur
          const px = cx - span / 2 + span * r(3) + Math.sin(u * (1.6 + r(4) * 1.4) + r(5) * TAU) * W * (what === 'coins' ? 0.02 : 0.06)
          const py = -0.12 * H + q ** 1.12 * H * 1.26
          const size = unitW * depth
          const flip = Math.cos(u * (3 + r(8) * 4) + r(9) * TAU)
          ctx.save()
          ctx.translate(px, py)
          ctx.rotate(r(6) * TAU + u * (r(7) - 0.5) * (what === 'coins' ? 3 : 5))
          if (what === 'coins') {
            ctx.scale(Math.max(0.08, Math.abs(flip)), 1)
            drawCoin(ctx, size, flip < 0, it.symbol)
          } else if (what === 'confetti') {
            ctx.scale(1, Math.max(0.1, Math.abs(flip)))
            ctx.fillStyle = palette[i % palette.length]
            ctx.fillRect(-size / 2, -size * 0.3, size, size * 0.6)
          } else if (what === 'asset') {
            if (img) {
              ctx.scale(1, 0.55 + 0.45 * Math.abs(flip))
              const ar = img.height / Math.max(1, img.width)
              ctx.drawImage(img, -size / 2, (-size * ar) / 2, size, size * ar)
            }
          } else {
            ctx.scale(1, Math.max(0.12, Math.abs(flip)))
            drawBill(ctx, size, it.symbol, flip < 0)
          }
          ctx.restore()
        }
      }
    },
    icons: {
      name: '成组小图标',
      desc: '一排 / 一格小图标依次弹出（Tabler 图标名，names 或 icon + count），highlight 前几个亮色、其余灰 —— 「10 个人里有 3 个」',
      draw(e) {
        const { ctx, W, H, look, it } = e
        const L = iconsLayout(it, W, H)
        const x = W * (it.x === undefined ? 0.5 : it.x)
        const y = H * (it.y === undefined ? 0.5 : it.y)
        const stagger = it.stagger === undefined ? 0.07 : Math.max(0, Number(it.stagger) || 0)
        const lt = it.__lt === undefined ? 99 : it.__lt
        const hiN = it.highlight !== undefined && Number.isFinite(Number(it.highlight)) ? Number(it.highlight) : L.n
        const on = it.color || look.accent
        const off = it.dim || '#9aa4b2'
        const plate = it.plate === false ? null : it.plate || look.paper
        L.cells.forEach((c, i) => {
          const q = clamp01((lt - i * stagger) / 0.2)
          if (q <= 0) return
          const s = E.back(q, 2.2)
          const col = i < hiN ? on : off
          ctx.save()
          ctx.translate(x + c.x, y + c.y)
          ctx.scale(s, s)
          if (plate) {
            ctx.save()
            ctx.shadowColor = rgba('#000000', 0.28)
            ctx.shadowBlur = L.size * 0.2
            ctx.shadowOffsetY = L.size * 0.06
            ctx.fillStyle = plate
            ctx.beginPath()
            ctx.arc(0, 0, L.size * 0.62, 0, TAU)
            ctx.fill()
            ctx.restore()
          }
          const art = e.kit && typeof e.kit.icon === 'function' ? e.kit.icon(c.name, col, L.size * 0.78) : null
          if (art) ctx.drawImage(art, -art.width / 2, -art.height / 2)
          else drawPerson(ctx, L.size * 0.78, col)
          if (c.label) {
            const ls = L.size * 0.3
            ctx.font = `800 ${ls.toFixed(1)}px ${DOC_SANS}`
            ctx.textAlign = 'center'
            ctx.textBaseline = 'middle'
            ctx.lineJoin = 'round'
            ctx.strokeStyle = rgba('#000000', 0.55)
            ctx.lineWidth = ls * 0.22
            ctx.strokeText(c.label, 0, L.size * 0.62 + ls * 0.9)
            ctx.fillStyle = '#ffffff'
            ctx.fillText(c.label, 0, L.size * 0.62 + ls * 0.9)
          }
          ctx.restore()
        })
      }
    },
    map: {
      name: '地图',
      desc: '一张地图卡：国家高亮、航线 / 油轮路线描出来、地点钉依次落下（合规画法：没装 china 数据包时只画海陆轮廓、不画国界、不高亮中国 / 印度，角上标「地图为示意图」）',
      draw(e) {
        const { ctx, W, H, look, it } = e
        const b = mapBox(it, W, H)
        const lt = it.__lt === undefined ? 99 : it.__lt
        const data = e.kit && typeof e.kit.map === 'function' ? e.kit.map(it.__key) : null
        const mono = look.gradeBg === 'mono'
        const sea = it.sea || (mono ? '#e3e1dc' : '#cfe1e8')
        const land = it.land || (mono ? '#c9c4b8' : '#efe8d6')
        const border = mono ? '#8d877b' : '#a39a86'
        const inset = b.w * 0.025
        ctx.save()
        ctx.translate(b.x - b.w / 2, b.y - b.h / 2)
        paperCard(ctx, b.w / 2, b.h / 2, b.w, b.h, '#fbfaf6', b.w * 0.03, W)
        ctx.save()
        rr(ctx, inset, inset, b.w - inset * 2, b.h - inset * 2, b.w * 0.02)
        ctx.clip()
        ctx.fillStyle = sea
        ctx.fillRect(inset, inset, b.w - inset * 2, b.h - inset * 2)
        if (data && typeof Path2D === 'function') {
          ctx.fillStyle = land
          if (data.land) ctx.fill(data.land)
          if (data.borders) {
            ctx.strokeStyle = border
            ctx.lineWidth = Math.max(0.6, W * 0.0012)
            ctx.stroke(data.borders)
          }
          const hk = E.out(clamp01((lt - data.hlAt) / 0.4))
          for (const h of data.hl) {
            ctx.fillStyle = rgba(h.color || look.accent, 0.85 * hk)
            ctx.fill(h.path)
            if (hk > 0) {
              ctx.strokeStyle = rgba(mix(h.color || look.accent, '#000000', 0.35), hk)
              ctx.lineWidth = Math.max(1, W * 0.0018)
              ctx.stroke(h.path)
            }
          }
          if (data.southSea) {
            ctx.strokeStyle = '#5d574c'
            ctx.fillStyle = '#5d574c'
            ctx.lineWidth = Math.max(0.6, W * 0.0012)
            ctx.fill(data.southSea)
            ctx.stroke(data.southSea)
          }
          for (const r of data.routes) {
            const p = clamp01((lt - r.at) / r.sec)
            if (p <= 0 || r.pts.length < 2) continue
            ctx.save()
            ctx.strokeStyle = r.color || look.accent
            ctx.lineWidth = Math.max(2, W * 0.0065)
            ctx.lineCap = 'round'
            ctx.lineJoin = 'round'
            if (r.dash) ctx.setLineDash([W * 0.014, W * 0.01])
            const tip = strokePart(ctx, r.pts, p)
            ctx.setLineDash([])
            if (tip) {
              ctx.fillStyle = r.color || look.accent
              ctx.beginPath()
              ctx.arc(tip[0], tip[1], W * 0.009, 0, TAU)
              ctx.fill()
              ctx.fillStyle = '#ffffff'
              ctx.beginPath()
              ctx.arc(tip[0], tip[1], W * 0.004, 0, TAU)
              ctx.fill()
            }
            ctx.restore()
          }
          const ls = Math.max(10, W * 0.026)
          for (const l of data.labels) {
            const k = clamp01((lt - l.at) / 0.3)
            if (k <= 0) continue
            ctx.save()
            ctx.globalAlpha *= k
            ctx.font = `800 ${ls.toFixed(1)}px ${DOC_SANS}`
            ctx.textAlign = 'center'
            ctx.textBaseline = 'middle'
            ctx.lineJoin = 'round'
            ctx.strokeStyle = rgba('#ffffff', 0.85)
            ctx.lineWidth = ls * 0.28
            ctx.strokeText(l.text, l.x, l.y)
            ctx.fillStyle = '#26231e'
            ctx.fillText(l.text, l.x, l.y)
            ctx.restore()
          }
          for (const pin of data.pins) {
            const q = clamp01((lt - pin.at) / 0.25)
            if (q <= 0) continue
            const s = E.back(q, 2) * W * 0.03
            ctx.save()
            ctx.translate(pin.x, pin.y)
            ctx.fillStyle = it.pinColor || look.accent
            ctx.strokeStyle = '#ffffff'
            ctx.lineWidth = Math.max(1, s * 0.12)
            ctx.beginPath()
            ctx.moveTo(0, 0)
            ctx.bezierCurveTo(-s * 0.9, -s * 1.1, -s * 0.6, -s * 2, 0, -s * 2)
            ctx.bezierCurveTo(s * 0.6, -s * 2, s * 0.9, -s * 1.1, 0, 0)
            ctx.closePath()
            ctx.fill()
            ctx.stroke()
            ctx.fillStyle = '#ffffff'
            ctx.beginPath()
            ctx.arc(0, -s * 1.35, s * 0.3, 0, TAU)
            ctx.fill()
            if (pin.label) {
              ctx.font = `800 ${ls.toFixed(1)}px ${DOC_SANS}`
              ctx.textAlign = 'left'
              ctx.textBaseline = 'middle'
              const tw = ctx.measureText(pin.label).width
              ctx.fillStyle = rgba('#141414', 0.82)
              rr(ctx, s * 0.6, -s * 1.35 - ls * 0.75, tw + ls * 0.8, ls * 1.5, ls * 0.4)
              ctx.fill()
              ctx.fillStyle = '#ffffff'
              ctx.fillText(pin.label, s * 0.6 + ls * 0.4, -s * 1.35)
            }
            ctx.restore()
          }
        } else {
          // 地图数据没加载上（缺 d3 / geo.js，或离线自检）：只画一张空的海图卡，提醒在 mount 里报
          ctx.fillStyle = rgba(land, 0.9)
          rr(ctx, b.w * 0.18, b.h * 0.3, b.w * 0.42, b.h * 0.34, b.w * 0.08)
          ctx.fill()
        }
        ctx.restore()
        // 合规：角上永远标「地图为示意图」
        cardText(ctx, '地图为示意图', b.w - inset * 1.6, b.h - inset * 1.6, Math.max(9, W * 0.018), rgba('#3a3834', 0.75), 600, 'right')
        ctx.restore()
      }
    }
  })

  // ── 第五版元件：设备屏幕 ─────────────────────────────────────────

  /**
   * 设备屏幕：手机 / 平板 / 笔记本 / 显示器 / 老电视 / 相框 / 拍立得，屏幕里放图片、视频，或者 content:"prev"（上一镜的最后一张画面）。
   * 参考片 Sam Altman 那条：上一幕缩进一台老电视的屏幕里、镜头拉出来 —— 配 trans:"screen"（画中画拉出）；
   * 反过来冲进屏幕穿到下一镜用 trans:"through"（from = 这个屏幕，content:"next"）。
   * w = 机身宽（画面宽的比例）；innerAspect = 屏幕高 / 宽（prev / next 时按画幅，切点上严丝合缝）。
   */
  const SCREEN_DEVICES = {
    phone: { name: '手机', inner: 2.1, bezel: 0.045, radius: 0.16, w: [0.42, 0.22] },
    tablet: { name: '平板', inner: 1.36, bezel: 0.05, radius: 0.07, w: [0.62, 0.34] },
    laptop: { name: '笔记本', inner: 0.625, bezel: 0.035, radius: 0.03, w: [0.84, 0.56] },
    monitor: { name: '显示器', inner: 0.5625, bezel: 0.026, radius: 0.015, w: [0.86, 0.58] },
    tv: { name: '老电视', inner: 0.75, bezel: 0.085, radius: 0.1, w: [0.8, 0.5] },
    frame: { name: '相框', inner: 1.25, bezel: 0.075, radius: 0.008, w: [0.66, 0.38] },
    polaroid: { name: '拍立得', inner: 1, bezel: 0.055, radius: 0.012, w: [0.56, 0.3] }
  }
  const SCREEN_DEVICE_KEYS = Object.keys(SCREEN_DEVICES)
  function screenGeom(it, W, H) {
    const key = SCREEN_DEVICES[it.device] ? it.device : W < H ? 'phone' : 'tv'
    const D = SCREEN_DEVICES[key]
    const portrait = W < H
    const bw = W * clamp(Number(it.w) > 0 ? Number(it.w) : D.w[portrait ? 0 : 1], 0.12, 1.6)
    const live = it.content === 'prev' || it.content === 'next'
    const ia = Number(it.innerAspect) > 0 ? clamp(Number(it.innerAspect), 0.3, 3) : live ? H / W : D.inner
    const bz = bw * D.bezel
    const iw = bw - bz * 2
    const ih = iw * ia
    // 机身：屏幕那一块 + 各自的「下巴」（笔记本键盘、显示器支架、电视面板和脚、拍立得的宽下边）
    const chin = key === 'polaroid' ? bw * 0.2 : key === 'tv' ? bw * 0.07 : 0
    const bodyH = ih + bz * 2 + chin
    const foot = key === 'laptop' ? bw * 0.07 : key === 'monitor' ? bw * 0.2 : key === 'tv' ? bw * 0.06 : 0
    const totalH = bodyH + foot
    const cx = W * (it.x === undefined ? 0.5 : Number(it.x))
    const cy = H * (it.y === undefined ? 0.45 : Number(it.y))
    const top = cy - totalH / 2
    return {
      key, D, cx, cy, bw, bodyH, totalH, bz, chin, foot,
      body: { x: cx - bw / 2, y: top, w: bw, h: bodyH },
      inner: { x: cx - iw / 2, y: top + bz, w: iw, h: ih },
      r: bw * D.radius
    }
  }

  Object.assign(COMPS, {
    screen: {
      name: '设备屏幕',
      desc: '手机 / 平板 / 笔记本 / 显示器 / 老电视 / 相框 / 拍立得，屏幕里放图片、视频，或者 content:"prev" 放上一镜的最后一张画面（配 trans:"screen" 从屏幕里拉出来）',
      draw(e) {
        const { ctx, W, H, look, it } = e
        const g = screenGeom(it, W, H)
        const unit = e.unit || Math.min(W, H) / 1080
        const { body, inner, bw, key } = g
        const src = it.content === 'prev' || it.content === 'next' ? (typeof e.frame === 'function' ? e.frame(it.content) : null) : e.img(it.asset)
        const bezelCol = strOf(it.color) || (key === 'tv' ? '#5b3b22' : key === 'frame' ? '#7a4a22' : key === 'polaroid' ? '#f6f3ea' : key === 'laptop' || key === 'monitor' ? '#202226' : '#141518')
        ctx.save()
        // 机身 + 投影
        ctx.save()
        if (it.shadow !== 0) {
          ctx.shadowColor = rgba('#000000', 0.42)
          ctx.shadowBlur = W * 0.03
          ctx.shadowOffsetY = W * 0.014
        }
        const grad = ctx.createLinearGradient(body.x, body.y, body.x + body.w, body.y + body.h)
        grad.addColorStop(0, mix(bezelCol, '#ffffff', key === 'polaroid' ? 0 : 0.12))
        grad.addColorStop(1, mix(bezelCol, '#000000', key === 'polaroid' ? 0.06 : 0.25))
        ctx.fillStyle = grad
        rr(ctx, body.x, body.y, body.w, body.h, g.r)
        ctx.fill()
        ctx.restore()
        // 机身边上一道高光（金属 / 木头的倒角）
        if (key !== 'polaroid') {
          ctx.strokeStyle = rgba('#ffffff', key === 'tv' || key === 'frame' ? 0.12 : 0.18)
          ctx.lineWidth = Math.max(1, 2.5 * unit)
          rr(ctx, body.x + 1.5 * unit, body.y + 1.5 * unit, body.w - 3 * unit, body.h - 3 * unit, g.r)
          ctx.stroke()
        }
        // 相框：里面一圈白卡纸
        let pic = inner
        if (key === 'frame') {
          ctx.fillStyle = '#f4f1e8'
          ctx.fillRect(inner.x, inner.y, inner.w, inner.h)
          const m = inner.w * 0.07
          pic = { x: inner.x + m, y: inner.y + m, w: inner.w - m * 2, h: inner.h - m * 2 }
        }
        // 屏幕：内容按「填满」裁进去
        const ir = key === 'phone' ? bw * 0.11 : key === 'tv' ? bw * 0.06 : key === 'tablet' ? bw * 0.035 : 0
        ctx.save()
        rr(ctx, pic.x, pic.y, pic.w, pic.h, ir)
        ctx.clip()
        if (src) {
          const R = coverRect(src, pic)
          ctx.drawImage(src, R.x, R.y, R.w, R.h)
        } else {
          const sg = ctx.createLinearGradient(pic.x, pic.y, pic.x, pic.y + pic.h)
          sg.addColorStop(0, mix(look.accent, '#0b0d12', 0.55))
          sg.addColorStop(1, '#07080b')
          ctx.fillStyle = sg
          ctx.fillRect(pic.x, pic.y, pic.w, pic.h)
        }
        if (key === 'tv') {
          // 显像管：扫描线 + 四角压暗（屏幕是鼓的）
          ctx.fillStyle = rgba('#000000', 0.1)
          const step = Math.max(2, 4 * unit)
          for (let y = pic.y; y < pic.y + pic.h; y += step) ctx.fillRect(pic.x, y, pic.w, step * 0.4)
          const vg = ctx.createRadialGradient(pic.x + pic.w / 2, pic.y + pic.h / 2, Math.min(pic.w, pic.h) * 0.3, pic.x + pic.w / 2, pic.y + pic.h / 2, Math.hypot(pic.w, pic.h) * 0.62)
          vg.addColorStop(0, rgba('#000000', 0))
          vg.addColorStop(1, rgba('#000000', 0.55))
          ctx.fillStyle = vg
          ctx.fillRect(pic.x, pic.y, pic.w, pic.h)
        }
        if (it.glare !== false && key !== 'polaroid' && key !== 'frame') {
          // 玻璃的斜向反光
          const gl = ctx.createLinearGradient(pic.x, pic.y, pic.x + pic.w, pic.y + pic.h)
          gl.addColorStop(0, rgba('#ffffff', 0.16))
          gl.addColorStop(0.45, rgba('#ffffff', 0.03))
          gl.addColorStop(0.46, rgba('#ffffff', 0))
          ctx.fillStyle = gl
          ctx.fillRect(pic.x, pic.y, pic.w, pic.h)
        }
        ctx.restore()
        // 各自的细节
        ctx.fillStyle = '#050506'
        if (key === 'phone') {
          rr(ctx, g.cx - bw * 0.12, inner.y + bw * 0.03, bw * 0.24, bw * 0.065, bw * 0.033)
          ctx.fill()
        } else if (key === 'tablet' || key === 'monitor' || key === 'laptop') {
          ctx.beginPath()
          ctx.arc(g.cx, body.y + g.bz * 0.5, Math.max(1.5, g.bz * 0.18), 0, TAU)
          ctx.fill()
        }
        if (key === 'laptop') {
          const y0 = body.y + body.h
          const kg = ctx.createLinearGradient(0, y0, 0, y0 + g.foot)
          kg.addColorStop(0, '#d5d8de')
          kg.addColorStop(1, '#9ea3ab')
          ctx.fillStyle = kg
          ctx.beginPath()
          ctx.moveTo(body.x - bw * 0.02, y0)
          ctx.lineTo(body.x + bw * 1.02, y0)
          ctx.lineTo(body.x + bw * 1.08, y0 + g.foot)
          ctx.lineTo(body.x - bw * 0.08, y0 + g.foot)
          ctx.closePath()
          ctx.fill()
          ctx.fillStyle = rgba('#000000', 0.18)
          rr(ctx, g.cx - bw * 0.1, y0, bw * 0.2, g.foot * 0.22, g.foot * 0.1)
          ctx.fill()
        } else if (key === 'monitor') {
          const y0 = body.y + body.h
          ctx.fillStyle = '#3a3d43'
          ctx.fillRect(g.cx - bw * 0.035, y0, bw * 0.07, g.foot * 0.8)
          ctx.beginPath()
          ctx.ellipse(g.cx, y0 + g.foot * 0.86, bw * 0.2, g.foot * 0.12, 0, 0, TAU)
          ctx.fill()
        } else if (key === 'tv') {
          // 面板上两个旋钮 + 两条腿
          const py = inner.y + inner.h + g.bz * 0.5 + g.chin * 0.45
          for (const k of [0.3, 0.42]) {
            ctx.fillStyle = '#2a1b10'
            ctx.beginPath()
            ctx.arc(body.x + bw * (1 - k * 0.5), py, bw * 0.03, 0, TAU)
            ctx.fill()
          }
          ctx.fillStyle = '#2a1b10'
          const y0 = body.y + body.h
          for (const sx of [-1, 1]) {
            ctx.beginPath()
            ctx.moveTo(g.cx + sx * bw * 0.3, y0)
            ctx.lineTo(g.cx + sx * bw * 0.36, y0 + g.foot)
            ctx.lineTo(g.cx + sx * bw * 0.33, y0 + g.foot)
            ctx.lineTo(g.cx + sx * bw * 0.27, y0)
            ctx.closePath()
            ctx.fill()
          }
        }
        ctx.restore()
      }
    }
  })

  // ── 第六版：动态排版风的元件（phrase / shape / checklist / symbol）───────
  /**
   * 对着六条励志 / 观点口播的 MG 逐帧看出来的（Comfort is a slow death、Confidence is proof、Live the present…，60fps）：
   * 字是主角 —— 一句话拆成一个个词按语速出，关键词大号粗体（强调色或墨色）、连接词很小很灰，大小词挤成一块；
   * 底极简（白影棚 / 整屏绿 / 黑）；素材是抠像、剪影、线稿图标和 UI 清单；转场全靠形状接形状（见 TRANS 的 dot / bloom / slide / liquid）。
   */
  const KIN_FAMILY = '"Helvetica Neue",Helvetica,Arial,"PingFang SC","Microsoft YaHei",sans-serif'
  const KIN_SERIF = 'Georgia,"Times New Roman","Songti SC","SimSun",serif'
  /** 颜色名（accent / accent2 / ink / mute / paper / white / black）或 #hex → 色值；认不出的用 fallback */
  function colorOf(name, look, fallback) {
    const s = strOf(name)
    if (!s) return fallback
    if (s === 'accent') return look.accent
    if (s === 'accent2') return look.accent2 || look.accent
    if (s === 'ink') return look.ink
    if (s === 'paper') return look.paper
    if (s === 'mute') return look.mute || mix(look.ink, look.paper, 0.5)
    if (s === 'white') return '#ffffff'
    if (s === 'black') return '#111111'
    if (/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(s)) return s
    return fallback
  }

  /** 动态排版一个词进场要多久（秒） */
  const PHRASE_IN_SEC = 0.32
  /** 逐词进场：blur 由虚变实、略缩小落位（默认，参考片几乎都是它）/ pop 弹出 / rise 升起 / slide 从左滑入 / fade 淡入 / type 逐字打出 */
  const PHRASE_INS = ['blur', 'pop', 'rise', 'slide', 'fade', 'type']
  /**
   * 一句拆成行和词：| 分行；行首 < 左对齐、> 右对齐（「than / you.」那种错开的小词）；
   * **词** 大号强调色、*词* 大号墨色、~~词~~ 大号带删除线、其余小号灰字。按空格切词（标记里可以带空格：**no smarter** 一起出）；
   * 中文不写空格就是一整块（要逐词出就用空格隔开：「舒适 是一种 **慢性死亡**」）。
   */
  function phraseLines(text) {
    const out = []
    for (const raw0 of String(text || '').split('|')) {
      let raw = raw0.trim()
      let align = ''
      if (raw.startsWith('<')) {
        align = 'left'
        raw = raw.slice(1).trim()
      } else if (raw.startsWith('>')) {
        align = 'right'
        raw = raw.slice(1).trim()
      }
      const words = []
      const re = /\*\*(.+?)\*\*|~~(.+?)~~|\*(.+?)\*|(\S+)/g
      let m
      while ((m = re.exec(raw))) {
        if (m[1] !== undefined) words.push({ text: m[1].trim(), tier: 'big', tone: 'accent' })
        else if (m[2] !== undefined) words.push({ text: m[2].trim(), tier: 'big', tone: 'ink', strike: true })
        else if (m[3] !== undefined) words.push({ text: m[3].trim(), tier: 'big', tone: 'ink' })
        else words.push({ text: m[4].replace(/\*/g, ''), tier: 'small', tone: 'mute' })
      }
      const kept = words.filter((w) => w.text)
      if (kept.length) out.push({ align, words: kept })
    }
    return out
  }
  /**
   * 动态排版的版面（px）：每个词的左沿、基线、字号、宽；整块的中心和宽高。draw / 取景 / 排版检查同一个口径。
   * size = 大号词的字号（画面高的比例，默认 0.068）；small = 小号词是大号的几成（默认 0.36）；w = 整块最宽多少（画面宽的比例，默认 0.84，宽了整块等比缩）；
   * 同一行的大小词共用一条基线（小词贴着大词的脚）；只有小词的一行行高松一点。
   */
  function phraseLayout(it, W, H) {
    const lines = phraseLines(it.text)
    const fam = it.font === 'serif' ? KIN_SERIF : KIN_FAMILY
    const bigWeight = `${it.italic === false ? '' : 'italic '}800`
    const smallWeight = '500'
    const big0 = H * (Number(it.size) > 0 ? clamp(Number(it.size), 0.015, 0.3) : 0.068)
    const ratio = Number(it.small) > 0 ? clamp(Number(it.small), 0.15, 1) : 0.36
    const maxW = W * (Number(it.w) > 0 ? clamp(Number(it.w), 0.2, 1.4) : 0.84)
    const boxed = Boolean(it.box)
    const lead = Number(it.lead) > 0 ? clamp(Number(it.lead), 0.6, 2) : 1
    const rows = []
    let bw = 0
    for (const L of lines) {
      const ws = []
      let x = 0
      let size = 0
      L.words.forEach((w, k) => {
        const s = w.tier === 'big' ? big0 : big0 * ratio
        const weight = w.tier === 'big' ? bigWeight : smallWeight
        if (k > 0) x += Math.min(s, ws[k - 1].size) * 0.28
        const width = emWidth(w.text, fam, weight) * s
        ws.push(Object.assign({}, w, { size: s, weight, x, w: width }))
        x += width
        size = Math.max(size, s)
      })
      const smallOnly = ws.every((w) => w.tier === 'small')
      const pad = boxed ? size * 0.3 : 0
      const h = boxed ? size * 1.36 : size * (smallOnly ? 1.25 : 0.98) * lead
      rows.push({ align: L.align, words: ws, w: x + pad * 2, h, size, pad })
      bw = Math.max(bw, x + pad * 2)
    }
    const k = bw > maxW && bw > 0 ? maxW / bw : 1
    const gap = boxed ? big0 * 0.12 * k : 0
    let total = 0
    for (const r of rows) total += r.h * k
    total += gap * Math.max(0, rows.length - 1)
    const blockW = bw * k
    const align = it.align === 'left' || it.align === 'right' ? it.align : 'center'
    const ax = W * (it.x === undefined ? 0.5 : Number(it.x))
    const cy = H * (it.y === undefined ? 0.42 : Number(it.y))
    // align left 时 x 是整块的左沿、right 时是右沿（和 title 一个口径）
    const left = align === 'left' ? ax : align === 'right' ? ax - blockW : ax - blockW / 2
    let y = cy - total / 2
    const words = []
    const outRows = []
    rows.forEach((r, ri) => {
      const rw = r.w * k
      const ra = r.align || align
      const rx = ra === 'left' ? left : ra === 'right' ? left + blockW - rw : left + (blockW - rw) / 2
      const rh = r.h * k
      // 字的视觉中心落在行中间：基线在中线往下 0.35 个（这一行最大的）字号
      const base = y + rh / 2 + r.size * k * 0.35
      const row = { x: rx, y, w: rw, h: rh, size: r.size * k, words: [] }
      for (const w of r.words) {
        const o = { text: w.text, tier: w.tier, tone: w.tone, strike: Boolean(w.strike), size: w.size * k, weight: w.weight, x: rx + (r.pad + w.x) * k, w: w.w * k, base, row: ri, idx: words.length }
        words.push(o)
        row.words.push(o)
      }
      outRows.push(row)
      y += rh + gap
    })
    return { rows: outRows, words, fam, boxed, w: Math.max(1, blockW), h: Math.max(1, total), cx: left + blockW / 2, cy }
  }
  /** 每个词什么时候开始进（元件内的秒数）：times 逐个给（工具层按转写的词时间戳填），没给的按上一个 + wordSec（默认 0.22） */
  function phraseTimes(it, n) {
    const per = Number(it.wordSec) > 0 ? clamp(Number(it.wordSec), 0.04, 2) : 0.22
    const given = Array.isArray(it.times) ? it.times.map((v) => (v === null || v === '' ? NaN : Number(v))) : []
    const out = []
    for (let k = 0; k < n; k += 1) {
      const g = given[k]
      if (Number.isFinite(g) && g >= 0) out.push(Math.max(g, k ? out[k - 1] : 0))
      else out.push(k === 0 ? 0 : out[k - 1] + per)
    }
    return out
  }
  /** 整句出完要多久（秒，从 delay 算起）：最后一个词进完；有删除线的等线画完 */
  function phraseSec(it) {
    const words = phraseLines(it.text).flatMap((l) => l.words)
    if (!words.length) return 0
    const times = phraseTimes(it, words.length)
    const lag = it.box ? 0.14 : 0
    let end = times[times.length - 1] + lag + PHRASE_IN_SEC
    words.forEach((w, k) => {
      if (w.strike) end = Math.max(end, times[k] + lag + PHRASE_IN_SEC + 0.1 + 0.3)
    })
    return end
  }

  /** 形状：圆 / 圆环 / 圆点 / 胶囊 / 圆角块 / 三角（对角块）/ 泼墨 / 坡地 */
  const SHAPE_KINDS = ['circle', 'ring', 'dot', 'pill', 'rect', 'tri', 'splat', 'hill']
  /** 能互相变形的（都画成圆角矩形：圆角 = 半宽时就是圆） */
  const ROUND_SHAPES = new Set(['circle', 'ring', 'dot', 'pill', 'rect'])
  /** 一种形状按自己的参数多大（px）：圆类按 size（短边比例，直径），其余按 w（画面宽比例）× h（画面高比例） */
  function shapeDims(kind, o, W, H) {
    const S = Math.min(W, H)
    const num = (v, d, lo, hi) => (Number(v) > 0 ? clamp(Number(v), lo, hi) : d)
    if (kind === 'circle' || kind === 'ring' || kind === 'splat') {
      const d = S * num(o.size, 0.5, 0.01, 4)
      return { w: d, h: d, r: d / 2 }
    }
    if (kind === 'dot') {
      const d = S * num(o.size, 0.05, 0.005, 0.5)
      return { w: d, h: d, r: d / 2 }
    }
    if (kind === 'pill') {
      const w = W * num(o.w, 0.46, 0.02, 2)
      const h = H * num(o.h, 0.055, 0.01, 1)
      return { w, h, r: Math.min(w, h) / 2 }
    }
    if (kind === 'rect') {
      const w = W * num(o.w, 0.6, 0.02, 3)
      const h = H * num(o.h, 0.28, 0.01, 3)
      const rad = o.radius === undefined || o.radius === null || o.radius === '' ? 0.08 : clamp(Number(o.radius) || 0, 0, 0.5)
      return { w, h, r: Math.min(w, h) * rad }
    }
    if (kind === 'tri') return { w: W * num(o.w, 1.1, 0.05, 3), h: H * num(o.h, 0.5, 0.05, 3), r: 0 }
    return { w: W * num(o.w, 1.4, 0.1, 4), h: H * num(o.h, 0.3, 0.02, 2), r: 0 }
  }
  /**
   * 形状这一刻的样子：种类、宽高、圆角、颜色、字（胶囊 / 卡片上的字）。
   * morph:{ to, at（元件内秒数）, sec, w, h, size, radius, color, text } = 点长成胶囊 / 卡片（「Live the present」里黑点变「Present」、白点变「Real life」卡）；
   * 只在圆角那几种之间变，字在变到一半以后浮现。
   */
  function shapeState(it, W, H, lt, look) {
    const kind = SHAPE_KINDS.includes(it.shape) ? it.shape : 'circle'
    const a = shapeDims(kind, it, W, H)
    const fill = colorOf(it.color, look, look.accent)
    const m = it.morph && typeof it.morph === 'object' ? it.morph : null
    if (!m) return { kind, w: a.w, h: a.h, r: a.r, fill, k: 0, text: strOf(it.text), textK: 1 }
    const to = SHAPE_KINDS.includes(m.to) && ROUND_SHAPES.has(m.to) && ROUND_SHAPES.has(kind) ? m.to : kind
    const b = shapeDims(to, Object.assign({}, it, { size: undefined, w: undefined, h: undefined, radius: undefined }, m), W, H)
    const at = Number(m.at) >= 0 && m.at !== null && m.at !== '' ? Number(m.at) : 0.5
    const sec = Number(m.sec) > 0 ? clamp(Number(m.sec), 0.1, 3) : 0.45
    const k = FOCUS_EASES.snap.fn(clamp01((lt - at) / sec))
    const fill2 = colorOf(m.color, look, fill)
    return {
      kind: k >= 0.5 ? to : kind,
      w: lerp(a.w, b.w, k),
      h: lerp(a.h, b.h, k),
      r: lerp(a.r, b.r, k),
      fill: k > 0.001 && fill2 !== fill ? mix(fill, fill2, k) : fill,
      k,
      text: strOf(m.text) || strOf(it.text),
      textK: strOf(m.text) ? clamp01((k - 0.55) / 0.45) : 1
    }
  }
  /** 形状变完要多久（元件内秒数） */
  const shapeMorphEnd = (it) => {
    const m = it.morph && typeof it.morph === 'object' ? it.morph : null
    if (!m) return 0
    const at = Number(m.at) >= 0 && m.at !== null && m.at !== '' ? Number(m.at) : 0.5
    return at + (Number(m.sec) > 0 ? clamp(Number(m.sec), 0.1, 3) : 0.45)
  }
  /**
   * 泼墨：一团墨芯 + 一圈长短不一的「溅出去的臂」（单数点伸出去、双数点收回来）+ 几滴甩在臂尖外面的小点；种子固定，每帧同一个样子。
   * （第一版是 14 个起伏都在 0.74–1.06 之间的圆，真机上看是一块圆角六边形，不像泼出去的墨）
   */
  function splatPath(ctx, x, y, r, seed, salt) {
    const n = 16
    const pts = []
    const arms = []
    for (let i = 0; i < n; i += 1) {
      const a = (TAU * i) / n + rsym(seed, salt * 29 + i, 141) * 0.16
      const q = rnd(seed, salt * 29 + i, 142)
      // 臂有长有短：平方一下让大多数臂中等、少数几条甩得很长（长短差得不够大就像一个瓶盖）
      const rr0 = i % 2 ? r * (0.74 + 0.46 * q * q) : r * (0.5 + 0.14 * q)
      pts.push([x + Math.cos(a) * rr0, y + Math.sin(a) * rr0])
      if (i % 2) arms.push({ a, len: rr0 })
    }
    ctx.beginPath()
    const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
    const m0 = mid(pts[n - 1], pts[0])
    ctx.moveTo(m0[0], m0[1])
    for (let i = 0; i < n; i += 1) {
      const p = pts[i]
      const q = mid(p, pts[(i + 1) % n])
      ctx.quadraticCurveTo(p[0], p[1], q[0], q[1])
    }
    ctx.closePath()
    // 小墨点甩在最长的几条臂外面（顺着臂的方向），不超出 1.2 倍半径：别飞到旁边的字上
    const longest = arms.slice().sort((p, q) => q.len - p.len).slice(0, 4)
    longest.forEach((arm, j) => {
      const dr = r * (0.035 + 0.05 * rnd(seed, salt * 31 + j, 145))
      const dist = Math.min(r * 1.2 - dr, arm.len + dr * 1.6 + r * 0.04 * rnd(seed, salt * 31 + j, 144))
      const a = arm.a + rsym(seed, salt * 31 + j, 143) * 0.08
      ctx.moveTo(x + Math.cos(a) * dist + dr, y + Math.sin(a) * dist)
      ctx.arc(x + Math.cos(a) * dist, y + Math.sin(a) * dist, dr, 0, TAU)
    })
  }

  /**
   * UI 清单：rows 每行 "文字" 或 { text, state: check（默认）| cross | empty, icon（Tabler 名）, at }。
   * style pill = 深色胶囊 + 左边圆开关、右边白图标（「Housing / Food / Entertainment」那种）；box = 透明行 + 方框（「To Do List」那种）；title 顶上一张白签。
   * 行一行行升上来（rowSec 默认 0.16），全出完 checkAt 秒（默认最后一行出完再 0.45 秒）开始一个个打勾（checkSec 默认 0.32）。
   */
  function checklistLayout(it, W, H) {
    const rows = (Array.isArray(it.rows) ? it.rows : [])
      .map((r) => (typeof r === 'string' || typeof r === 'number' ? { text: String(r) } : r && typeof r === 'object' ? r : null))
      .filter((r) => r && strOf(r.text))
      .slice(0, 10)
      .map((r) => ({ text: strOf(r.text), state: r.state === 'cross' || r.state === 'empty' ? r.state : 'check', icon: strOf(r.icon), at: Number(r.at) >= 0 && r.at !== null && r.at !== '' ? Number(r.at) : NaN }))
    const style = it.style === 'box' ? 'box' : 'pill'
    const fs = H * (Number(it.size) > 0 ? clamp(Number(it.size), 0.01, 0.08) : style === 'pill' ? 0.024 : 0.026)
    const title = strOf(it.title)
    let w = W * (Number(it.w) > 0 ? clamp(Number(it.w), 0.2, 1) : style === 'pill' ? 0.62 : 0.66)
    if (style === 'box' && !(Number(it.w) > 0)) {
      // 方框行没有底色，整块按内容收窄：不然几行短字挤在一块 0.66 宽的左边，整块看着偏左（真机自检的 To Do List）
      const textW = Math.max(0, ...rows.map((r) => emWidth(r.text, KIN_FAMILY, '500') * fs))
      const titleW = title ? emWidth(title, KIN_FAMILY, 'italic 800') * fs * 1.25 + fs * 0.875 : 0
      w = Math.min(w, Math.max(fs * 1.68 + textW, titleW, W * 0.2))
    }
    const rowH = style === 'pill' ? fs * 2.3 : fs * 1.9
    const gap = style === 'pill' ? fs * 0.6 : fs * 0.55
    const titleH = title ? fs * 2.6 : 0
    const h = titleH + rows.length * rowH + Math.max(0, rows.length - 1) * gap
    const rowSec = it.rowSec !== undefined && it.rowSec !== null && it.rowSec !== '' ? clamp(Number(it.rowSec) || 0, 0, 2) : 0.16
    const appear = rows.map((_, k) => (title ? 0.18 : 0) + k * rowSec)
    const last = appear.length ? appear[appear.length - 1] : 0
    const checkAt = Number(it.checkAt) >= 0 && it.checkAt !== null && it.checkAt !== '' ? Number(it.checkAt) : last + 0.45
    const checkSec = it.checkSec !== undefined && it.checkSec !== null && it.checkSec !== '' ? clamp(Number(it.checkSec) || 0, 0, 3) : 0.32
    let n = 0
    const check = rows.map((r) => {
      if (r.state === 'empty') return Infinity
      if (Number.isFinite(r.at)) return r.at
      return checkAt + checkSec * n++
    })
    return { rows, style, w, h, fs, rowH, gap, title, titleH, appear, check }
  }
  /** 打勾：圆 / 方框里画一笔对勾（p 0–1 画到哪），半径 r */
  function tickPath(ctx, x, y, r, p) {
    const pts = [[x - r * 0.46, y + r * 0.02], [x - r * 0.12, y + r * 0.36], [x + r * 0.5, y - r * 0.34]]
    drawPolyline(ctx, pts, p)
  }
  function crossPath(ctx, x, y, r, p) {
    const a = clamp01(p * 2)
    const b = clamp01(p * 2 - 1)
    if (a > 0) drawPolyline(ctx, [[x - r * 0.4, y - r * 0.4], [x + r * 0.4, y + r * 0.4]], a)
    if (b > 0) drawPolyline(ctx, [[x + r * 0.4, y - r * 0.4], [x - r * 0.4, y + r * 0.4]], b)
  }
  /** 折线画到 p（0–1，按长度） */
  function drawPolyline(ctx, pts, p) {
    const seg = []
    let total = 0
    for (let i = 1; i < pts.length; i += 1) {
      const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
      seg.push(l)
      total += l
    }
    const want = total * clamp01(p)
    ctx.beginPath()
    ctx.moveTo(pts[0][0], pts[0][1])
    let acc = 0
    for (let i = 1; i < pts.length; i += 1) {
      const l = seg[i - 1]
      if (acc + l >= want) {
        const f = l > 0 ? (want - acc) / l : 0
        ctx.lineTo(lerp(pts[i - 1][0], pts[i][0], f), lerp(pts[i - 1][1], pts[i][1], f))
        break
      }
      ctx.lineTo(pts[i][0], pts[i][1])
      acc += l
    }
    ctx.stroke()
  }

  /** 线稿符号（自己会动）：heart 心跳 / clock 指针在走 / check 打勾 / cross 打叉 / ecg 心电图 / icon 一个 Tabler 图标（icon 写名字） */
  const SYMBOLS = ['heart', 'clock', 'check', 'cross', 'ecg', 'icon']
  /** 符号多大（px，直径）、外框 */
  function symbolBox(it, W, H) {
    const S = Math.min(W, H)
    const d = S * (Number(it.size) > 0 ? clamp(Number(it.size), 0.03, 1.2) : 0.22)
    const x = W * (it.x === undefined ? 0.5 : Number(it.x))
    const y = H * (it.y === undefined ? 0.45 : Number(it.y))
    if (it.symbol === 'ecg' && !it.ring) return { x, y, w: d * 1.7, h: d * 0.62, d }
    const k = it.ring ? 1.34 : 1.05
    return { x, y, w: d * k, h: d * k, d }
  }
  /** 心形（中心在 (x, y)、宽约 s） */
  function heartPath(ctx, x, y, s) {
    const k = s / 2
    ctx.beginPath()
    ctx.moveTo(x, y + k * 0.78)
    ctx.bezierCurveTo(x - k * 1.15, y + k * 0.05, x - k * 0.95, y - k * 0.95, x - k * 0.02, y - k * 0.42)
    ctx.lineTo(x, y - k * 0.38)
    ctx.lineTo(x + k * 0.02, y - k * 0.42)
    ctx.bezierCurveTo(x + k * 0.95, y - k * 0.95, x + k * 1.15, y + k * 0.05, x, y + k * 0.78)
    ctx.closePath()
  }
  /** 心电图那条线：x0..x1 一条平线，一个尖峰从左往右走（u 0–1 是尖峰走到哪） */
  function ecgLine(ctx, x0, x1, y, amp, u) {
    const w = x1 - x0
    const c = x0 + w * u
    const pts = [[x0, y]]
    const spike = [[-0.09, 0], [-0.06, -0.18], [-0.035, 0.12], [0, -1], [0.03, 0.62], [0.06, 0], [0.12, -0.22], [0.17, 0]]
    for (const [dx, dy] of spike) {
      const px0 = c + dx * w * 0.6
      if (px0 > x0 && px0 < x1) pts.push([px0, y + dy * amp])
    }
    pts.push([x1, y])
    drawPolyline(ctx, pts, 1)
  }

  Object.assign(COMPS, {
    phrase: {
      name: '动态排版',
      desc: '一句话拆成一个个词按语速出（动态排版风的主角）：**词** 大号强调色、*词* 大号墨色、~~词~~ 大号带删除线、其余小号灰字；| 分行，行首 < / > 左右对齐；box 给每行垫一块白 / 黑 / 强调色字框',
      draw(e) {
        const { ctx, look, it } = e
        const L = phraseLayout(it, e.W, e.H)
        if (!L.words.length) return
        const lt = it.__lt === undefined ? 99 : it.__lt
        const times = phraseTimes(it, L.words.length)
        const mode = PHRASE_INS.includes(it.wordIn) ? it.wordIn : 'blur'
        // 底多亮（照片底 = null：按深底、字加一圈软影子）；底是强调色本身（绿影棚）时强调色字换成白 / 墨
        const photo = it.__tone === null
        const tone = typeof it.__tone === 'number' ? it.__tone : photo ? 0.2 : lumOf(look.bg)
        const dark = tone < 0.5
        const bgHex = it.__bgHex || null
        const accent0 = colorOf(it.accent, look, look.accent)
        const accent = bgHex && hexDist(accent0, bgHex) < 110 ? (dark ? '#ffffff' : look.ink) : accent0
        const ink = colorOf(it.color, look, dark ? '#ffffff' : look.ink)
        const mute = colorOf(it.mute, look, dark ? '#ededed' : look.mute || '#8a8a8a')
        const boxC = L.boxed ? colorOf(it.box === true ? 'white' : it.box, look, '#ffffff') : null
        const onLight = boxC ? lumOf(boxC) > 0.55 : false
        const colorFor = (w) => {
          if (boxC) {
            if (w.tone === 'accent') return hexDist(accent0, boxC) < 110 ? (onLight ? '#1a1a1a' : '#ffffff') : accent0
            if (w.tier === 'small') return onLight ? '#6b6b6b' : '#d6d6d6'
            return onLight ? '#1a1a1a' : '#ffffff'
          }
          return w.tone === 'accent' ? accent : w.tier === 'small' ? mute : ink
        }
        const parentF = ctx.filter && ctx.filter !== 'none' ? `${ctx.filter} ` : ''
        const lag = L.boxed ? 0.14 : 0
        // 字框：每行一块，从左往右长出来（这一行第一个词的时间起，0.22 秒长满），字随后浮现
        if (boxC) {
          for (const row of L.rows) {
            if (!row.words.length) continue
            const q = clamp01((lt - times[row.words[0].idx]) / 0.22)
            if (q <= 0) continue
            ctx.save()
            ctx.fillStyle = boxC
            ctx.fillRect(row.x, row.y, row.w * E.out(q), row.h)
            ctx.restore()
          }
        }
        ctx.textAlign = 'left'
        ctx.textBaseline = 'alphabetic'
        for (const w of L.words) {
          const t = times[w.idx] + lag
          const q = clamp01((lt - t) / PHRASE_IN_SEC)
          if (q <= 0) continue
          const k = E.out(q)
          let a = 1
          let s = 1
          let dx = 0
          let dy = 0
          let blur = 0
          let text = w.text
          if (mode === 'blur') {
            a = clamp01(q * 2)
            s = lerp(1.18, 1, k)
            blur = (1 - k) * w.size * 0.16
          } else if (mode === 'pop') {
            a = clamp01(q * 5)
            s = Math.max(0.001, E.back(q, 2))
          } else if (mode === 'rise') {
            a = clamp01(q * 2.5)
            dy = (1 - k) * w.size * 0.55
          } else if (mode === 'slide') {
            a = clamp01(q * 2.5)
            dx = -(1 - k) * w.size * 0.9
          } else if (mode === 'fade') a = E.smooth(q)
          else if (mode === 'type') {
            const chars = [...w.text]
            text = chars.slice(0, Math.max(1, Math.ceil(chars.length * q))).join('')
          }
          const cx = w.x + w.w / 2
          const cy = w.base - w.size * 0.35
          ctx.save()
          ctx.globalAlpha *= a
          ctx.translate(cx + dx, cy + dy)
          ctx.scale(s, s)
          ctx.translate(-cx, -cy)
          if (blur > 0.35) ctx.filter = `${parentF}blur(${blur.toFixed(2)}px)`
          if (photo && !boxC) {
            ctx.shadowColor = rgba('#000000', 0.45)
            ctx.shadowBlur = w.size * 0.18
            ctx.shadowOffsetY = w.size * 0.04
          }
          ctx.font = `${w.weight} ${w.size.toFixed(1)}px ${L.fam}`
          ctx.fillStyle = colorFor(w)
          ctx.fillText(text, w.x, w.base)
          ctx.restore()
          if (w.strike) {
            const sq = clamp01((lt - t - PHRASE_IN_SEC - 0.1) / 0.3)
            if (sq > 0) {
              ctx.save()
              ctx.strokeStyle = colorOf(it.strikeColor, look, dark ? '#ffffff' : look.strike || look.ink)
              ctx.lineWidth = Math.max(1.5, w.size * 0.085)
              ctx.lineCap = 'round'
              const y = w.base - w.size * 0.3
              ctx.beginPath()
              ctx.moveTo(w.x - w.size * 0.04, y)
              ctx.lineTo(w.x - w.size * 0.04 + (w.w + w.size * 0.08) * E.out(sq), y)
              ctx.stroke()
              ctx.restore()
            }
          }
        }
      }
    },
    shape: {
      name: '形状',
      desc: '圆 / 圆环 / 圆点 / 胶囊 / 圆角块 / 三角对角块 / 泼墨 / 坡地（动态排版风的装饰和转场接口）：color 颜色名或 #hex，soft 软边（大绿圆点装饰），text 写字，morph 点长成胶囊 / 卡片，draw 圆环画出来',
      draw(e) {
        const { ctx, W, H, look, it, seed } = e
        const lt = it.__lt === undefined ? 99 : it.__lt
        const st = shapeState(it, W, H, lt, look)
        const x = W * (it.x === undefined ? 0.5 : Number(it.x))
        const y = H * (it.y === undefined ? 0.5 : Number(it.y))
        const parentF = ctx.filter && ctx.filter !== 'none' ? `${ctx.filter} ` : ''
        const soft = clamp(Number(it.soft) || 0, 0, 1)
        ctx.save()
        if (soft > 0.01) ctx.filter = `${parentF}blur(${(soft * Math.min(st.w, st.h) * 0.12).toFixed(2)}px)`
        ctx.fillStyle = st.fill
        if (st.kind === 'ring') {
          const lw = Math.max(1.5, st.w * (Number(it.stroke) > 0 ? clamp(Number(it.stroke), 0.005, 0.4) : 0.035))
          const p = it.draw ? clamp01(it.__p === undefined ? 1 : it.__p) : 1
          ctx.strokeStyle = st.fill
          ctx.lineWidth = lw
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.arc(x, y, Math.max(1, st.w / 2 - lw / 2), -Math.PI / 2, -Math.PI / 2 + TAU * p)
          ctx.stroke()
        } else if (ROUND_SHAPES.has(st.kind)) {
          rr(ctx, x - st.w / 2, y - st.h / 2, st.w, st.h, st.r)
          ctx.fill()
        } else if (st.kind === 'tri') {
          const corner = ['tl', 'tr', 'bl', 'br'].includes(it.corner) ? it.corner : 'br'
          const x0 = x - st.w / 2
          const x1 = x + st.w / 2
          const y0 = y - st.h / 2
          const y1 = y + st.h / 2
          ctx.beginPath()
          if (corner === 'br') {
            ctx.moveTo(x1, y0)
            ctx.lineTo(x1, y1)
            ctx.lineTo(x0, y1)
          } else if (corner === 'bl') {
            ctx.moveTo(x0, y0)
            ctx.lineTo(x1, y1)
            ctx.lineTo(x0, y1)
          } else if (corner === 'tr') {
            ctx.moveTo(x0, y0)
            ctx.lineTo(x1, y0)
            ctx.lineTo(x1, y1)
          } else {
            ctx.moveTo(x0, y0)
            ctx.lineTo(x1, y0)
            ctx.lineTo(x0, y1)
          }
          ctx.closePath()
          ctx.fill()
        } else if (st.kind === 'hill') {
          // 一道坡：上沿是一条平缓的弧（中间高、两头低），下面铺到外框底
          const x0 = x - st.w / 2
          const x1 = x + st.w / 2
          const y0 = y - st.h / 2
          const y1 = y + st.h / 2
          const lift = st.h * (it.curve === undefined || it.curve === null || it.curve === '' ? 0.18 : clamp(Number(it.curve) || 0, -1, 1))
          ctx.beginPath()
          ctx.moveTo(x0, y0 + lift)
          ctx.quadraticCurveTo(x, y0 - lift, x1, y0 + lift)
          ctx.lineTo(x1, y1)
          ctx.lineTo(x0, y1)
          ctx.closePath()
          ctx.fill()
        } else {
          splatPath(ctx, x, y, st.w / 2, seed, it.__salt || 0)
          ctx.fill()
        }
        ctx.restore()
        if (st.text && st.textK > 0 && st.kind !== 'ring') {
          const fs = Math.min(st.h * 0.4, (st.w * 0.8) / Math.max(0.5, emWidth(st.text, KIN_FAMILY, '700')))
          ctx.save()
          ctx.globalAlpha *= st.textK
          ctx.font = `700 ${fs.toFixed(1)}px ${KIN_FAMILY}`
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillStyle = colorOf(it.textColor, look, inkOn(st.fill))
          ctx.fillText(st.text, x, y)
          ctx.restore()
        }
      }
    },
    checklist: {
      name: '清单打勾',
      desc: 'UI 清单：行一行行升上来，再一个个打勾（state:"cross" 打叉、"empty" 不勾）；style pill 深色胶囊 + 圆开关、box 方框行；title 顶上一张白签；行尾 icon 放 Tabler 图标',
      draw(e) {
        const { ctx, W, H, look, it } = e
        const L = checklistLayout(it, W, H)
        if (!L.rows.length) return
        const lt = it.__lt === undefined ? 99 : it.__lt
        const x = W * (it.x === undefined ? 0.5 : Number(it.x))
        const y = H * (it.y === undefined ? 0.45 : Number(it.y))
        const x0 = x - L.w / 2
        let top = y - L.h / 2
        const tone = typeof it.__tone === 'number' ? it.__tone : lumOf(look.bg)
        const dark = tone < 0.5
        const accent = colorOf(it.accent, look, look.accent)
        const bgHex = it.__bgHex || null
        const lineC = colorOf(it.color, look, dark ? '#ffffff' : look.ink)
        const tickC = colorOf(it.checkColor, look, L.style === 'box' ? (bgHex && hexDist(accent, bgHex) < 110 ? lineC : accent) : '#ffffff')
        const crossC = colorOf(it.crossColor, look, L.style === 'box' ? tickC : '#e5483f')
        const fs = L.fs
        ctx.save()
        ctx.textBaseline = 'middle'
        ctx.textAlign = 'left'
        if (L.title) {
          const q = clamp01(lt / 0.3)
          if (q > 0) {
            const tf = fs * 1.25
            ctx.font = `italic 800 ${tf.toFixed(1)}px ${KIN_FAMILY}`
            const tw = ctx.measureText(L.title).width + tf * 0.7
            ctx.save()
            ctx.globalAlpha *= clamp01(q * 2)
            ctx.fillStyle = colorOf(it.titleBox, look, '#f2f2f2')
            ctx.fillRect(x0, top, tw * E.out(q), tf * 1.45)
            ctx.fillStyle = colorOf(it.titleColor, look, accent)
            if (q > 0.5) ctx.fillText(L.title, x0 + tf * 0.35, top + tf * 0.74)
            ctx.restore()
          }
          top += L.titleH
        }
        L.rows.forEach((r, k) => {
          const ry = top + k * (L.rowH + L.gap)
          const cy = ry + L.rowH / 2
          const q = clamp01((lt - L.appear[k]) / 0.3)
          if (q <= 0) return
          const ek = E.out(q)
          const cq = clamp01((lt - L.check[k]) / 0.26)
          ctx.save()
          ctx.globalAlpha *= clamp01(q * 2)
          ctx.translate(0, (1 - ek) * L.rowH * 0.7)
          if (L.style === 'pill') {
            ctx.fillStyle = colorOf(it.pill, look, '#2a2a2a')
            rr(ctx, x0, ry, L.w, L.rowH, L.rowH / 2)
            ctx.fill()
            const tr = L.rowH * 0.3
            const tx = x0 + L.rowH * 0.5
            // 圆开关：没勾是白的，勾上从中间长出强调色（打叉是红的），再画一笔白勾
            ctx.fillStyle = '#ffffff'
            ctx.beginPath()
            ctx.arc(tx, cy, tr, 0, TAU)
            ctx.fill()
            if (cq > 0 && r.state !== 'empty') {
              ctx.fillStyle = r.state === 'cross' ? crossC : accent
              ctx.beginPath()
              ctx.arc(tx, cy, tr * Math.max(0.001, E.back(clamp01(cq * 1.4), 1.8)), 0, TAU)
              ctx.fill()
              ctx.strokeStyle = '#ffffff'
              ctx.lineWidth = Math.max(1.5, tr * 0.24)
              ctx.lineCap = 'round'
              ctx.lineJoin = 'round'
              const pq = clamp01((cq - 0.3) / 0.7)
              if (pq > 0) (r.state === 'cross' ? crossPath : tickPath)(ctx, tx, cy, tr, pq)
            }
            ctx.fillStyle = '#ffffff'
            ctx.font = `600 ${fs.toFixed(1)}px ${KIN_FAMILY}`
            ctx.fillText(r.text, x0 + L.rowH * 0.98, cy)
            if (r.icon) {
              const art = e.kit && typeof e.kit.icon === 'function' ? e.kit.icon(r.icon, '#ffffff', L.rowH * 0.5) : null
              if (art) ctx.drawImage(art, x0 + L.w - L.rowH * 0.5 - art.width / 2, cy - art.height / 2)
            }
          } else {
            const b = fs * 1.05
            const bx = x0 + b / 2
            ctx.strokeStyle = lineC
            ctx.lineWidth = Math.max(1.2, fs * 0.08)
            ctx.strokeRect(bx - b / 2, cy - b / 2, b, b)
            if (cq > 0 && r.state !== 'empty') {
              ctx.strokeStyle = r.state === 'cross' ? crossC : tickC
              ctx.lineWidth = Math.max(1.5, fs * 0.11)
              ctx.lineCap = 'round'
              ctx.lineJoin = 'round'
                ; (r.state === 'cross' ? crossPath : tickPath)(ctx, bx, cy, b * 0.62, cq)
            }
            ctx.fillStyle = lineC
            ctx.font = `500 ${fs.toFixed(1)}px ${KIN_FAMILY}`
            ctx.fillText(r.text, x0 + b * 1.6, cy)
          }
          ctx.restore()
        })
        ctx.restore()
      }
    },
    symbol: {
      name: '线稿符号',
      desc: '自己会动的线稿符号：heart 心跳（ring:true 套一个白圈 + 心电图线）/ clock 指针在走 / check 打勾 / cross 打叉 / ecg 心电图 / icon 一个 Tabler 图标',
      draw(e) {
        const { ctx, look, it } = e
        const B = symbolBox(it, e.W, e.H)
        const d = B.d
        const lt = it.__lt === undefined ? 99 : it.__lt
        const tone = typeof it.__tone === 'number' ? it.__tone : lumOf(look.bg)
        const dark = tone < 0.5
        const line = dark ? '#ffffff' : look.ink
        const kind = SYMBOLS.includes(it.symbol) ? it.symbol : 'heart'
        const x = B.x
        const y = B.y
        ctx.save()
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        if (it.ring) {
          ctx.strokeStyle = colorOf(it.ringColor, look, line)
          ctx.lineWidth = Math.max(1.5, d * 0.035)
          ctx.beginPath()
          ctx.arc(x, y, d * 0.64, 0, TAU)
          ctx.stroke()
        }
        if (kind === 'heart') {
          const bpm = Number(it.bpm) > 0 ? clamp(Number(it.bpm), 20, 200) : 70
          const u = ((lt * bpm) / 60) % 1
          const beat = Math.exp(-(((u - 0.1) / 0.05) ** 2)) + 0.6 * Math.exp(-(((u - 0.3) / 0.05) ** 2))
          const col = colorOf(it.color, look, '#e8362c')
          if (it.ecg !== false && it.ring) {
            ctx.strokeStyle = rgba(col, 0.75)
            ctx.lineWidth = Math.max(1, d * 0.012)
            ecgLine(ctx, x - d * 0.6, x + d * 0.6, y, d * 0.3, (lt * 0.7) % 1)
          }
          if (beat > 0.05) {
            ctx.fillStyle = rgba(col, 0.22 * beat)
            ctx.beginPath()
            ctx.arc(x, y, d * (0.42 + 0.1 * beat), 0, TAU)
            ctx.fill()
          }
          ctx.fillStyle = col
          heartPath(ctx, x, y, d * 0.42 * (1 + 0.13 * beat))
          ctx.fill()
        } else if (kind === 'clock') {
          const col = colorOf(it.color, look, line)
          ctx.strokeStyle = col
          ctx.lineWidth = Math.max(1.5, d * 0.03)
          ctx.beginPath()
          ctx.arc(x, y, d * 0.48, 0, TAU)
          ctx.stroke()
          const speed = Number(it.speed) > 0 ? clamp(Number(it.speed), 0.01, 10) : 0.45
          const a0 = Number.isFinite(Number(it.from)) ? Number(it.from) : 0.3
          const am = TAU * (a0 + lt * speed) - Math.PI / 2
          const ah = TAU * (a0 / 12 + 0.62 + (lt * speed) / 12) - Math.PI / 2
          ctx.lineWidth = Math.max(1.5, d * 0.028)
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.lineTo(x + Math.cos(am) * d * 0.38, y + Math.sin(am) * d * 0.38)
          ctx.moveTo(x, y)
          ctx.lineTo(x + Math.cos(ah) * d * 0.25, y + Math.sin(ah) * d * 0.25)
          ctx.stroke()
          ctx.fillStyle = col
          ctx.beginPath()
          ctx.arc(x, y, d * 0.03, 0, TAU)
          ctx.fill()
        } else if (kind === 'check' || kind === 'cross') {
          const col = colorOf(it.color, look, kind === 'check' ? look.accent : '#e5483f')
          const p = clamp01(it.__p === undefined ? 1 : it.__p)
          if (it.plate !== false) {
            ctx.fillStyle = col
            ctx.beginPath()
            ctx.arc(x, y, d * 0.48 * Math.max(0.001, E.back(clamp01(p * 1.6), 1.6)), 0, TAU)
            ctx.fill()
          }
          ctx.strokeStyle = it.plate !== false ? inkOn(col) === '#1a1a1a' ? '#1a1a1a' : '#ffffff' : col
          ctx.lineWidth = Math.max(2, d * 0.09)
          const pq = it.plate !== false ? clamp01((p - 0.3) / 0.7) : p
          if (pq > 0) (kind === 'check' ? tickPath : crossPath)(ctx, x, y, d * 0.48, pq)
        } else if (kind === 'ecg') {
          ctx.strokeStyle = colorOf(it.color, look, look.accent)
          ctx.lineWidth = Math.max(1.5, d * 0.03)
          ecgLine(ctx, x - d * 0.8, x + d * 0.8, y, d * 0.28, (lt * 0.7) % 1)
        } else {
          const art = e.kit && typeof e.kit.icon === 'function' && strOf(it.icon) ? e.kit.icon(strOf(it.icon), colorOf(it.color, look, line), d * 0.9) : null
          if (art) ctx.drawImage(art, x - art.width / 2, y - art.height / 2)
          else {
            ctx.strokeStyle = colorOf(it.color, look, line)
            ctx.lineWidth = Math.max(1.5, d * 0.03)
            ctx.beginPath()
            ctx.arc(x, y, d * 0.4, 0, TAU)
            ctx.stroke()
          }
        }
        ctx.restore()
      }
    }
  })

  const COMP_KEYS = Object.keys(COMPS)
  /** 自带出场节奏的元件：默认不再叠一层弹出（方块自己一块块弹、签名自己写、衬条自己长、印章自己砸、圈注 / 箭头自己画、小图标自己一个个弹、雨自己落；动态排版逐词出、清单逐行出） */
  const SELF_ANIMATED = new Set(['tiles', 'sign', 'band', 'cloud', 'stamp', 'mark', 'arrow', 'icons', 'rain', 'phrase', 'checklist'])
  /** 不写 layer 时的默认层：云和雨盖在最上面；新闻卡、地图、图表卡是「摆在桌上的东西」，在中景；其余（字）在前景 */
  const DEFAULT_LAYER = { cloud: 'over', rain: 'over', doc: 'mid', map: 'mid', bars: 'mid', line: 'mid', compare: 'mid', screen: 'mid', shape: 'mid', checklist: 'mid', symbol: 'mid' }

  /** 地图里各样东西什么时候出来（元件内的秒数）：高亮 → 航线一条条描 → 地点钉一个个落；draw 和取景 / 音效同一个口径 */
  function mapTimes(it) {
    const routes = Array.isArray(it.routes) ? it.routes : it.route ? [it.route] : []
    const pins = Array.isArray(it.pins) ? it.pins : []
    const base = Number(it.inSec) > 0 ? Number(it.inSec) : 0.26
    const hlAt = base + 0.1
    const rt = routes.map((r, i) => ({ at: base + 0.25 + i * 0.35, sec: r && Number(r.sec) > 0 ? clamp(Number(r.sec), 0.3, 6) : 1.2 }))
    const pinAt = pins.map((_, i) => base + 0.35 + i * 0.18)
    const end = Math.max(hlAt + 0.4, ...rt.map((r) => r.at + r.sec), ...pinAt.map((x) => x + 0.25))
    return { hlAt, routes: rt, pins: pinAt, end }
  }

  // ── 规划：参数 → 镜头表（纯函数，离线自检直接调） ──────────────

  /**
   * 把 shots 展开成带绝对时间的镜头表。
   *
   * 口径：第一镜从 0 开始，每镜的 d 就是它的长度，首尾相接，没有重叠。
   * 甩镜的「上一镜甩出去」吃的是上一镜自己最后 0.3 秒，不往后借时间。
   * 不给 d 的按 3 秒（实测 14 镜平均 3.5）。总长和场景时长对不上会报出来。
   */
  function plan(spec) {
    const S = spec || {}
    const look = canonicalLook(S.look)
    const lookKey = look
    /**
     * 统一调色（见 TREATS）：grade:false / 'none' 全关；grade:'halftone' 这类字符串 = 底和贴纸都用它；
     * grade:{ bg, sticker } 分开给；不给按配色档（纪录黑白整套去色，其余真实照片底统一色调、贴纸原样）。
     */
    const gradeRole = (role) => {
      const g = S.grade
      if (g === false || g === 'none') return 'none'
      if (typeof g === 'string' && TREATS[g]) return g
      if (g && typeof g === 'object' && TREATS[g[role]]) return g[role]
      const def = role === 'bg' ? LOOKS[look].gradeBg : LOOKS[look].gradeSticker
      return TREATS[def] ? def : 'none'
    }
    const seed = (Number(S.seed) || 20260927) >>> 0
    const duration = Number(S.duration) > 0 ? Number(S.duration) : 0
    // 聚焦镜头要按像素算「目标在哪、推多近」：mount 传画幅进来，离线自检不传就按竖屏 1080×1920
    const W = Number(S.width) > 0 ? Number(S.width) : 1080
    const H = Number(S.height) > 0 ? Number(S.height) : 1920
    const notes = []
    const shots = []
    let t = 0
    const src = Array.isArray(S.shots) ? S.shots : []
    const safe = safeOf(S.safe)
    const aspects = S.assetAspect && typeof S.assetAspect === 'object' ? S.assetAspect : {}
    src.forEach((raw, i) => {
      const s = raw || {}
      const at = `第 ${i + 1} 镜`
      const d = Number(s.d) > 0 ? Number(s.d) : 3
      const bgSpec = s.bg && typeof s.bg === 'object' ? s.bg : { kind: s.bg || 'sky' }
      const bgKind = BGS[bgSpec.kind] ? bgSpec.kind : 'sky'
      if (bgSpec.kind && !BGS[bgSpec.kind]) notes.push(`${at}：没有底「${bgSpec.kind}」，用了 sky（有：${BG_KEYS.join(' / ')}）`)
      const camSpec = s.cam && typeof s.cam === 'object' ? s.cam : { move: s.cam || 'focus' }
      const camMove = CAMS[camSpec.move] ? camSpec.move : 'focus'
      if (camSpec.move && !CAMS[camSpec.move]) notes.push(`${at}：没有运镜「${camSpec.move}」，用了 focus 聚焦跟拍（有：${CAM_KEYS.join(' / ')}）`)
      const trans = s.trans === undefined || s.trans === null || s.trans === '' ? 'cut' : TRANS[s.trans] ? s.trans : 'cut'
      if (s.trans && !TRANS[s.trans]) notes.push(`${at}：没有过渡「${s.trans}」，用了硬切（有：${TRANS_KEYS.join(' / ')}）`)
      const whipDir = DIRS[s.whipDir] ? s.whipDir : 'up'
      if (s.whipDir && !DIRS[s.whipDir]) notes.push(`${at}：没有甩镜方向「${s.whipDir}」，用了 up（有：${DIR_KEYS.join(' / ')}）`)
      const whipSec = clamp(Number(s.whipSec) > 0 ? Number(s.whipSec) : 0.8, 0.2, Math.max(0.2, d * 0.8))
      if (trans === 'whip' && i === 0) notes.push(`${at}：第一镜前面没有镜头，甩镜只有「甩进来」那半`)
      if (trans === 'push' && i === 0) notes.push(`${at}：第一镜前面没有镜头，推镜穿越只有「冲进来」那半`)
      if (TRANS[trans].pair && i === 0) notes.push(`${at}：第一镜前面没有镜头，「${TRANS[trans].name}」是从黑场过渡进来的`)
      // 两镜合成的过渡：方向（不写按 whipDir）、整个过渡多长
      const transDir = TRANS_DIRS.includes(s.dir) ? s.dir : TRANS_DIRS.includes(s.transDir) ? s.transDir : DIRS[s.whipDir] ? s.whipDir : ''
      const transSec = Number(s.transSec) > 0 ? clamp(Number(s.transSec), 0.2, 3) : 0
      if (s.bg && typeof s.bg === 'object' && bgSpec.treat !== undefined && !TREATS[bgSpec.treat]) notes.push(`${at}：底的调色「${bgSpec.treat}」不认识（有：${TREAT_KEYS.join(' / ')}），按默认`)
      const mapped = (Array.isArray(s.items) ? s.items : []).map((rawIt, k) => {
        const it = Object.assign({}, rawIt)
        const where = `${at}第 ${k + 1} 个元件`
        if (!COMPS[it.kind]) {
          notes.push(`${where}：没有「${it.kind}」（有：${COMP_KEYS.join(' / ')}）`)
          it.kind = null
          return it
        }
        // 同一个元件在整段里的身份（缓存 / 地图数据按它找）、在这一镜里的序号（待机动作的相位、印章的墨点按它错开）
        it.__key = `${i}:${k}`
        it.__salt = k
        if (it.layer !== undefined && LAYERS[it.layer] === undefined) notes.push(`${where}：没有层「${it.layer}」，用了默认`)
        it.layer = LAYERS[it.layer] === undefined ? DEFAULT_LAYER[it.kind] || 'fg' : it.layer
        if (it.enter !== undefined && !ENTERS[it.enter]) notes.push(`${where}：没有入场「${it.enter}」，用了默认`)
        it.enter = ENTERS[it.enter]
          ? it.enter
          : DECOR_LAYERS.has(it.layer)
            ? 'none'
            : SELF_ANIMATED.has(it.kind)
              ? 'none'
              : it.kind === 'doc' || it.kind === 'map' || it.kind === 'screen'
                ? 'rise'
                : it.kind === 'shape' || it.kind === 'symbol'
                  ? 'grow'
                  : 'pop'
        if ((it.enter === 'type' || it.enter === 'words' || it.enter === 'scramble') && !(it.kind === 'title' || it.kind === 'label' || it.kind === 'band' || it.kind === 'ui')) {
          notes.push(`${where}：${it.kind} 不支持「${it.enter}」（只有 title / label / band / ui 能逐字），当直接出现`)
        }
        if (it.kind === 'title' && it.face !== undefined && !TITLE_FACES[it.face]) {
          notes.push(`${where}：没有字型「${it.face}」（有：${TITLE_FACE_KEYS.join(' / ')}），用了 block 粗描边立体字`)
          delete it.face
        }
        // 默认时长：从下面飞入 0.6（手机升起约 20 帧）、从侧面 0.4（标签卡约 11 帧）、
        // 底衬条 0.14（4 帧长满）、其余 0.26
        const sideways = it.from === 'left' || it.from === 'right'
        it.inSec =
          Number(it.inSec) > 0
            ? Number(it.inSec)
            : it.enter === 'fly'
              ? sideways
                ? 0.4
                : 0.6
              : ENTERS[it.enter].sec
                ? ENTERS[it.enter].sec
                : it.kind === 'band'
                  ? 0.14
                  : 0.26
        it.delay = Number(it.delay) > 0 ? Number(it.delay) : 0
        // 物件自己的动画（第五版）：默认进完场之后开始
        if (it.anim !== undefined && it.anim !== null && it.anim !== '' && it.anim !== 'none') {
          if (!ANIMS[it.anim]) {
            notes.push(`${where}：没有动画「${it.anim}」（有：${ANIM_KEYS.join(' / ')}），不做`)
            delete it.anim
          } else {
            const want = Number(it.animAt)
            it.animAt = it.animAt !== undefined && it.animAt !== null && it.animAt !== '' && Number.isFinite(want) ? clamp(want, 0, d) : Math.min(d, it.delay + it.inSec + 0.12)
            if (it.anim === 'cross') it.__crossSec = Math.max(0.6, d - it.animAt)
          }
        } else delete it.anim
        // 前景道具层：默认虚焦（blur 0 = 不虚）
        if (it.layer === 'near') it.__defocus = it.blur === undefined ? 0.6 : clamp(Number(it.blur) || 0, 0, 1.5)
        else if (Number(it.blur) > 0) it.__defocus = clamp(Number(it.blur), 0, 1.5)
        // 画出来的元件：一笔画多久
        if ((it.kind === 'mark' || it.kind === 'arrow') && !(Number(it.drawSec) > 0)) it.drawSec = it.kind === 'mark' ? 0.5 : 0.55
        // 第六版：打勾 / 打叉的符号、画出来的圆环也是「一笔画出来」
        if (((it.kind === 'symbol' && (it.symbol === 'check' || it.symbol === 'cross')) || (it.kind === 'shape' && it.shape === 'ring' && it.draw)) && !(Number(it.drawSec) > 0)) it.drawSec = it.kind === 'symbol' ? 0.45 : 0.6
        if (it.kind === 'symbol' && it.symbol !== undefined && !SYMBOLS.includes(it.symbol)) notes.push(`${where}：没有符号「${it.symbol}」（有：${SYMBOLS.join(' / ')}），画了 heart`)
        if (it.kind === 'shape' && it.shape !== undefined && !SHAPE_KINDS.includes(it.shape)) notes.push(`${where}：没有形状「${it.shape}」（有：${SHAPE_KINDS.join(' / ')}），画了 circle`)
        if (it.kind === 'phrase' && it.wordIn !== undefined && !PHRASE_INS.includes(it.wordIn)) notes.push(`${where}：逐词进场「${it.wordIn}」不认识（有：${PHRASE_INS.join(' / ')}），用了 blur`)
        // 默认位置写进元件里：drawShot 的旋转 / 缩放绕 (x, y) 转，印章的斜角、出场的缩放才转在它自己身上
        if (it.y === undefined && (it.kind === 'stamp' || it.kind === 'badge' || it.kind === 'counter')) it.y = 0.3
        if (it.kind === 'stamp' && it.rot === undefined) it.rot = -12
        // 印章画在什么底上（纯色卡底上换色、浅色纸底上才正片叠底）：实测纪录黑白档朱红的章盖在朱红的纯色卡上，看不见
        if (it.kind === 'stamp') it.__bg = bgKind
        if (it.kind === 'doc' && it.rot === undefined) it.rot = -1.2
        // 素材的真实比例（make_reel_scene 抠图 / 入库时量的）：镜头取景要在图加载之前就知道它多高
        if ((it.kind === 'sticker' || it.kind === 'doc' || it.kind === 'rain') && it.asset && Number(aspects[it.asset]) > 0) it.__aspect = Number(aspects[it.asset])
        // 贴纸质感：模切白边（px@1080）、胶带 / 图钉、调色
        if (it.kind === 'sticker' || it.kind === 'doc') {
          if (it.tape !== undefined && it.tape !== 'top' && it.tape !== 'corners' && it.tape !== 'none' && it.tape !== false) {
            notes.push(`${where}：胶带「${it.tape}」不认识（有：top / corners / none），不贴`)
            it.tape = 'none'
          }
          if (it.tape === undefined) it.tape = it.kind === 'doc' ? 'top' : it.frame === 'print' && !it.pin && lookKey !== 'crimson' ? 'top' : 'none'
        }
        if (it.kind === 'sticker') {
          const def = Number(LOOKS[lookKey].stickerCut) || 0
          // 第七版：黑底 / 白底按亮度抠的（火、烟、光、线稿）不加模切白边（白边一圈火苗不像样）；劈成两半的也不加（白边不跟着两半走）
          const lumaKey = it.key === 'black' || it.key === 'white' || (it.key && typeof it.key === 'object' && (it.key.color === 'black' || it.key.color === 'white'))
          const noCutDefault = lumaKey || it.split || (it.frame === 'circle' || it.frame === 'stamp')
          it.__cut =
            it.frame === 'print' || it.cut === false || it.split
              ? 0
              : Number.isFinite(Number(it.cut)) && it.cut !== true && it.cut !== null && it.cut !== ''
                ? clamp(Number(it.cut), 0, 40)
                : it.cut === true
                  ? def || 12
                  : noCutDefault
                    ? 0
                    : def
        }
        if (it.treat !== undefined && !TREATS[it.treat]) {
          notes.push(`${where}：调色「${it.treat}」不认识（有：${TREAT_KEYS.join(' / ')}），按默认`)
          delete it.treat
        }
        if (it.kind === 'sticker' || it.kind === 'rain') it.__treat = it.treat || (it.kind === 'sticker' ? gradeRole('sticker') : 'none')
        // 剪影的颜色跟着元件走（同一张抠像可以一镜白剪影、一镜黑剪影）：tone 颜色名或 #hex，默认墨色
        if (it.__treat === 'silhouette') it.__treat = silhouetteKey(colorOf(it.tone, LOOKS[lookKey], LOOKS[lookKey].ink))
        // 第七版：只留一种颜色（keepColor，默认强调色）；素材自己带底的先按 key 抠掉底（绿幕 / 黑底 / 白底），再接调色
        if (it.__treat === 'keep') it.__treat = keepKey(colorOf(it.keepColor, LOOKS[lookKey], LOOKS[lookKey].accent), it.keepTol)
        if (it.kind === 'sticker' || it.kind === 'rain') {
          const kk = keyKeyOf(it.key)
          if (it.key !== undefined && it.key !== false && !kk) notes.push(`${where}：key="${typeof it.key === 'object' ? JSON.stringify(it.key) : it.key}" 不认识（green / blue / black / white / #hex，或 { color, tol, soft }），不抠`)
          if (kk) it.__treat = it.__treat && it.__treat !== 'none' ? `${kk}+${it.__treat}` : kk
        }
        if (it.kind === 'doc') it.__treat = it.treat || 'none'
        // 第七版：同一个位置换图（swap:[{ at, asset }]，或 assets:[…] + swapEvery 秒按节拍轮换）；at 是这一镜的秒数
        if (it.kind === 'sticker') {
          let sw = Array.isArray(it.swap) ? it.swap.filter((x) => x && typeof x === 'object' && strOf(x.asset) && Number.isFinite(Number(x.at))) : []
          if (!sw.length && Array.isArray(it.assets) && it.assets.length > 1 && Number(it.swapEvery) > 0) {
            const every = clamp(Number(it.swapEvery), 0.05, 5)
            const list = it.assets.map(strOf).filter(Boolean)
            for (let j = 1, at = (Number(it.delay) || 0) + every; at < d - 0.02 && j < 80; j += 1, at += every) sw.push({ at, asset: list[j % list.length] })
          }
          sw = sw.map((x) => ({ at: clamp(Number(x.at), 0, d), asset: strOf(x.asset) })).sort((a, b) => a.at - b.at)
          if (sw.length) it.__swap = sw
          else delete it.__swap
          it.__swapFx = it.swapFx === 'flip' || it.swapFx === 'pop' ? it.swapFx : 'cut'
        }
        // 第七版：字里透出画面（fill:"bg" 用这一镜的底那张图，{ asset } 用一张素材）
        if (it.fill !== undefined && it.fill !== null && it.fill !== false) {
          if (it.fill === 'bg') it.__fillKey = bgKind === 'asset' && bgSpec.asset ? String(bgSpec.asset) : ''
          else if (typeof it.fill === 'object' && strOf(it.fill.asset)) it.__fillKey = strOf(it.fill.asset)
          else if (typeof it.fill === 'string' && it.fill !== 'ghost' && it.fill !== 'glass') it.__fillKey = strOf(it.fill)
        }
        // 第七版字段的口径：不认识的报出来、按不做处理
        if (it.blend !== undefined && it.blend !== null && it.blend !== '' && !BLENDS[it.blend]) {
          notes.push(`${where}：混合模式「${it.blend}」不认识（有：${BLEND_KEYS.join(' / ')}），按正常叠`)
          delete it.blend
        }
        if (it.kind === 'ui' && it.ui !== undefined && !UI_KINDS.includes(it.ui)) notes.push(`${where}：UI「${it.ui}」不认识（有：${UI_KINDS.join(' / ')}），画了 bubble`)
        if (it.kind === 'sticker' && it.frame !== undefined && it.frame !== null && it.frame !== '' && it.frame !== 'none' && !['print', 'circle', 'stamp'].includes(it.frame)) {
          notes.push(`${where}：边框「${it.frame}」不认识（有：print / circle / stamp），不加框`)
          delete it.frame
        }
        if (it.kind === 'sticker' && it.backdrop) {
          const bk = typeof it.backdrop === 'string' ? it.backdrop : it.backdrop && it.backdrop.kind
          if (bk !== 'contour' && bk !== 'hole') {
            notes.push(`${where}：背景板「${bk}」不认识（有：contour / hole），不画`)
            delete it.backdrop
          }
        }
        if (it.quad !== undefined && !(Array.isArray(it.quad) && it.quad.length === 8 && it.quad.every((v) => Number.isFinite(Number(v))))) {
          notes.push(`${where}：quad 要 8 个数（左上、右上、右下、左下四个角的 x, y，画面比例），不钉`)
          delete it.quad
        }
        if (it.kind === 'sticker' && it.swapFx !== undefined && !['cut', 'pop', 'flip'].includes(it.swapFx)) notes.push(`${where}：换图方式「${it.swapFx}」不认识（有：cut / pop / flip），硬换`)
        // 待机小动作：贴纸默认轻轻漂（钉着的那种左右摆、胶带贴住的不动），其余不动
        if (it.idle !== undefined && it.idle !== 'auto' && !IDLES[it.idle]) notes.push(`${where}：没有待机动作「${it.idle}」（有：${Object.keys(IDLES).join(' / ')}），用了默认`)
        it.idle = IDLES[it.idle] ? it.idle : it.kind === 'sticker' ? (it.pin ? 'sway' : it.tape === 'top' || it.tape === 'corners' ? 'none' : 'float') : 'none'
        // 行内标记（==词== / ~~词~~）：默认进场 / 打完字之后划
        const marked =
          ((it.kind === 'title' || it.kind === 'label' || it.kind === 'band') && markLines(it.text).some((l) => l.marks.length)) ||
          (it.kind === 'doc' && (markLines(it.title).some((l) => l.marks.length) || markLines(it.body).some((l) => l.marks.length) || (it.region && typeof it.region === 'object')))
        if (marked) {
          // 新闻卡先让人看一秒标题（划的时候镜头要推近那一句，卡片别的地方会被推出去），再划
          const auto = it.delay + (it.kind === 'doc' ? it.inSec + 1 : animSec(it) + 0.12)
          const want = Number(it.markAt)
          it.markAt = it.markAt !== undefined && it.markAt !== null && it.markAt !== '' && Number.isFinite(want) ? clamp(want, it.delay, d) : Math.min(auto, Math.max(it.delay, d - 0.5))
          it.markSec = Number(it.markSec) > 0 ? clamp(Number(it.markSec), 0.1, 3) : it.kind === 'doc' ? 0.6 : 0.45
        } else delete it.markAt
        // 出场 / 镜内换图：outAt（这一镜的第几秒）开始走，outSec 走完；不写 outAt 就在镜尾走
        if (it.out !== undefined && it.out !== null && it.out !== '' && it.out !== 'none' && it.out !== false) {
          if (!EXITS[it.out]) {
            notes.push(`${where}：没有出场「${it.out}」（有：${EXIT_KEYS.join(' / ')}），不出场`)
            delete it.out
          } else {
            it.outSec = Number(it.outSec) > 0 ? clamp(Number(it.outSec), 0.1, 2) : EXITS[it.out].sec
            const ready = it.delay + Math.max(it.inSec, animSec(it))
            const want = it.outAt !== undefined && it.outAt !== null && it.outAt !== '' && Number.isFinite(Number(it.outAt)) ? Number(it.outAt) : d - it.outSec
            it.outAt = clamp(want, Math.min(ready, d), d)
            if (want < ready - 1e-6) notes.push(`${where}：outAt=${want} 早于它进场完（${Math.round(ready * 100) / 100} 秒），挪到进场完再走`)
          }
        } else delete it.out
        keepInSafe(it, W, H, safe, notes, `${where}（${it.kind}）`)
        // 大字所在那块底多亮（挑字色 / 实心块的颜色用；照片底 = null）
        if (it.kind === 'title') it.__tone = bgToneAt(Object.assign({}, bgSpec, { kind: bgKind }), LOOKS[lookKey], it.y === undefined ? 0.2 : Number(it.y))
        // 第六版：动态排版的字 / 清单 / 符号也按底挑颜色；底是纯色（影棚、纯色卡、两色）时记下颜色，强调色字压在同色底上换色
        if (it.kind === 'phrase' || it.kind === 'checklist' || it.kind === 'symbol') {
          const yy = it.y === undefined ? (it.kind === 'phrase' ? 0.42 : 0.45) : Number(it.y)
          const spec = Object.assign({}, bgSpec, { kind: bgKind })
          it.__tone = bgToneAt(spec, LOOKS[lookKey], yy)
          it.__bgHex = bgHexAt(spec, LOOKS[lookKey], yy)
        }
        return it
      })
      // 第二遍：圈注 / 箭头按序号（从 0 数）引用这一镜的别的元件
      const refOf = (v) => (typeof v === 'number' && Number.isInteger(v) ? v : typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : null)
      mapped.forEach((it, k) => {
        if (!it.kind || (it.kind !== 'mark' && it.kind !== 'arrow')) return
        const raw = (Array.isArray(s.items) ? s.items : [])[k] || {}
        const where = `${at}第 ${k + 1} 个元件（${it.kind}）`
        const target = (v, label) => {
          const n = refOf(v)
          if (n === null) return null
          const t = mapped[n]
          if (!t || !t.kind || n === k) {
            notes.push(`${where}：${label}=${v} 没有这个元件（元件从 0 数，这一镜有 ${mapped.length} 个）`)
            return null
          }
          return t
        }
        const ready = (t) => t.delay + Math.max(t.inSec, animSec(t))
        if (it.kind === 'mark') {
          const t = target(it.to, 'to')
          if (!t) return
          // 圈住谁就跟着谁：同一层、同一个变换中心、同样的转角 / 放大 / 自转 / 待机 —— 镜头推、元件漂，圈都套得住
          it.__box = itemBox(t, W, H)
          it.x = t.x
          it.y = t.y
          it.rot = t.rot
          it.grow = t.grow
          it.spin = t.spin
          it.layer = t.layer
          it.idle = t.idle
          it.idleAmp = t.idleAmp
          it.__salt = t.__salt
          it.__follow = t
          /**
           * 圈在色卡上的换一支对比色的笔：实测纪录黑白档的「欧元」标签卡是朱红的，朱红的叉画在上面完全看不见。
           * 标签卡按它的卡色、衬条按条色、方块按块色比；和强调色差不多就用黑 / 白。
           */
          if (!it.color) {
            const L = LOOKS[lookKey]
            const host = t.kind === 'label' ? t.color || L.accent : t.kind === 'band' ? t.color || L.ink : t.kind === 'tiles' ? t.plate || L.paper : t.kind === 'stamp' ? t.color || L.stamp : ''
            const a = hex2rgb(L.accent)
            const h = host ? hex2rgb(host) : null
            if (h && Math.hypot(a[0] - h[0], a[1] - h[1], a[2] - h[2]) < 90) it.color = lumOf(host) > 0.55 ? '#1a1a1a' : '#ffffff'
          }
          if (raw.delay === undefined) it.delay = ready(t) + 0.15
          if (!it.out && t.out) {
            it.out = t.out
            it.outAt = t.outAt
            it.outSec = t.outSec
          }
          return
        }
        const end = (v, label) => {
          const t = target(v, label)
          if (t) return { box: itemBox(t, W, H), t }
          if (Array.isArray(v) && v.length >= 2) return { pt: [W * Number(v[0]), H * Number(v[1])] }
          if (v && typeof v === 'object' && refOf(v) === null) return { pt: [W * (Number(v.x) || 0), H * (Number(v.y) || 0)] }
          return null
        }
        const A = end(it.from, 'from')
        const B = end(it.to, 'to')
        const ca = A ? A.pt || [A.box.x, A.box.y] : [W * 0.3, H * 0.6]
        const cb = B ? B.pt || [B.box.x, B.box.y] : [W * 0.7, H * 0.4]
        // 从元件的边上出发、停在另一个元件的边上（不是从中心戳进去）
        const edge = (P, c, toward) => {
          if (!P || !P.box) return c
          const dx = toward[0] - c[0]
          const dy = toward[1] - c[1]
          const tt = Math.min(dx ? (P.box.w / 2) * 1.08 / Math.abs(dx) : Infinity, dy ? (P.box.h / 2) * 1.08 / Math.abs(dy) : Infinity)
          return tt < 1 ? [c[0] + dx * tt, c[1] + dy * tt] : c
        }
        it.__from = edge(A, ca, cb)
        it.__to = edge(B, cb, ca)
        if (raw.layer === undefined) it.layer = (B && B.t && B.t.layer) || (A && A.t && A.t.layer) || 'fg'
        if (raw.delay === undefined) {
          const ends = [A, B].filter((P) => P && P.t).map((P) => ready(P.t))
          if (ends.length) it.delay = Math.max(...ends) + 0.1
        }
      })
      const items = mapped.filter((it) => it.kind)
      /**
       * 大画布：元件带 group（make_reel_scene 按 groups 摆好、拍平进来的）就是一张画布上的几组。
       * 每个元件的远近 __z：写了 z 按 z；不写按组轮着给（BOARD.zs），遮挡层最近、底层最远。
       */
      const board = items.some((it) => Number.isInteger(it.group))
      const gmeta = Array.isArray(s.groups) ? s.groups.map((g) => (g && typeof g === 'object' ? g : {})) : []
      if (board) {
        for (const it of items) {
          const meta = Number.isInteger(it.group) ? gmeta[it.group] || {} : {}
          const zg = Number(meta.z) > 0 ? clamp(Number(meta.z), 0.4, 2.5) : Number.isInteger(it.group) ? BOARD.zs[it.group % BOARD.zs.length] : 1
          it.__z = Number(it.z) > 0 ? clamp(Number(it.z), 0.4, 3) : it.layer === 'near' ? BOARD.nearZ : it.layer === 'over' ? BOARD.overZ : it.layer === 'bg' ? BOARD.bgZ : zg
        }
      }
      // 配色档可以带一套跟拍默认（动态排版：不拽、不歪、推得轻）；cam 里写了的照 cam
      const camForFocus = LOOKS[lookKey].focus
        ? Object.assign({}, LOOKS[lookKey].focus, Object.fromEntries(Object.entries(camSpec).filter(([, v]) => v !== undefined && v !== null && v !== '')))
        : camSpec
      const focus = camMove === 'focus' ? focusPlan(camForFocus, items, d, trans, W, H, seed, i, notes, at, safe, { board, groups: gmeta }) : null
      const bgTreatOf = (spec) => {
        const t0 = TREATS[spec.treat] ? spec.treat : gradeRole('bg')
        return t0 === 'keep' ? keepKey(colorOf(spec.keepColor, LOOKS[lookKey], LOOKS[lookKey].accent), spec.keepTol) : t0
      }
      const bgTreat = bgKind === 'asset' ? bgTreatOf(bgSpec) : 'none'
      /**
       * 第七版：一镜里换底（bg.swap:[{ at, asset | kind | treat, fx }]）—— 人 / 物件 / 字都不动，只有后面的底换掉：
       * 参考片里红色方块闪 4 帧换成夜战场、展台不动后面的房间按年份换、绿幕被烟雾吞掉、底一下变成红黑双色调。
       * fx：cut 硬换（默认）/ blocks 半透明色块跳 4 帧 / ink 墨团从一角涌过来 / sweep 一道光扫过 / negative 负片一帧 / flash 白闪一帧。
       */
      const SWAP_FX = ['cut', 'blocks', 'ink', 'sweep', 'negative', 'flash']
      const bgSwaps = (Array.isArray(bgSpec.swap) ? bgSpec.swap : [])
        .filter((x) => x && typeof x === 'object' && Number.isFinite(Number(x.at)))
        .map((x) => {
          const kind = BGS[x.kind] ? x.kind : strOf(x.asset) ? 'asset' : bgKind
          const spec = Object.assign({}, bgSpec, { swap: undefined }, x, { kind })
          if (kind === 'asset' && !strOf(spec.asset)) spec.asset = bgSpec.asset
          // 前景默认跟着换（人留在原地）；这一张写 front:false 就不要前景
          if (x.front === false) delete spec.__front
          if (x.fx !== undefined && !SWAP_FX.includes(x.fx)) notes.push(`${at}：换底的 fx「${x.fx}」不认识（有：${SWAP_FX.join(' / ')}），硬换`)
          return Object.assign(spec, { at: clamp(Number(x.at), 0, d), fx: SWAP_FX.includes(x.fx) ? x.fx : 'cut', __treat: kind === 'asset' ? bgTreatOf(spec) : 'none' })
        })
        .sort((a, b) => a.at - b.at)
      if (trans === 'zoomin' && i === 0) notes.push(`${at}：第一镜前面没有镜头，推进物件只有「落下来」那半`)
      /**
       * 冲击震动（第五版）：砸下 / 掉落落地、印章落地那一下镜头震一下（cam.shake 调强弱，0 / false 关），再加上手写的 cam.shakes:[{ at, amp }]。
       * 用户：「基本上只有镜头拉近、拉远、移动」—— 冲击感是参考片里重音的标配。
       */
      const shakeK = camSpec.shake === false || camSpec.shake === 0 ? 0 : Number(camSpec.shake) > 0 ? clamp(Number(camSpec.shake), 0, 3) : 1
      const shakes = []
      if (shakeK > 0) {
        for (const it of items) {
          if (it.enter === 'slam') shakes.push({ at: it.delay + it.inSec * ENTER_HIT.slam, amp: shakeK })
          else if (it.enter === 'drop') shakes.push({ at: it.delay + it.inSec * ENTER_HIT.drop, amp: 0.45 * shakeK })
          else if (it.kind === 'stamp') shakes.push({ at: it.delay + STAMP_IMPACT, amp: 0.7 * shakeK })
        }
      }
      if (Array.isArray(camSpec.shakes)) {
        for (const k of camSpec.shakes) {
          const a = Number(k && typeof k === 'object' ? k.at : k)
          if (Number.isFinite(a) && a >= 0 && a < d) shakes.push({ at: a, amp: clamp(k && Number(k.amp) > 0 ? Number(k.amp) : 1, 0.1, 3) })
        }
      }
      shakes.sort((a, b) => a.at - b.at)
      const camNum = (v, lo, hi) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? clamp(Number(v), lo, hi) : 0)
      const T = TRANS[trans]
      shots.push({
        index: i,
        t,
        d,
        end: t + d,
        bg: Object.assign({}, bgSpec, { kind: bgKind, __treat: bgTreat }, bgSwaps.length ? { swap: bgSwaps } : { swap: undefined }),
        cam: { move: camMove, amount: Number(camSpec.amount) > 0 ? Number(camSpec.amount) : 0.05, dir: camSpec.dir === -1 ? -1 : 1 },
        focus,
        trans,
        whipDir,
        whipSec,
        items,
        board,
        groups: gmeta,
        // 第五版：景深、希区柯克变焦、整镜歪、冲击震动、两镜合成过渡的方向 / 长短
        dof: camNum(camSpec.dof, 0, 1.5),
        dolly: camNum(camSpec.dolly, -0.6, 0.6),
        roll: camNum(camSpec.roll, -20, 20),
        shakes,
        ...(T.pair ? { transSec, dir: transDir } : {}),
        // 第六版：形状过渡（收成圆点 / 色块圆盖 / 液体灌满）用什么颜色（颜色名或 #hex；不写按配色档的强调色）
        ...(T.pair && strOf(s.transColor) ? { transColor: strOf(s.transColor) } : {}),
        ...(trans === 'zoomin' || T.from ? { __from: s.from } : {}),
        ...(T.to ? { __to: s.to } : {})
      })
      t += d
    })
    /**
     * 推进物件：冲着上一镜的哪个元件推进去。from = 上一镜的元件序号（从 0 数）；
     * 不给就挑上一镜里最大的那张贴纸 / 卡片 / 地图 / 图表，都没有就冲着画面中心推。
     */
    /** 一镜里最大的那个「物件」（贴纸 / 屏幕 / 新闻卡 / 地图 / 图表）：推进物件、穿越、匹配剪不写序号时用它 */
    const biggest = (list) => {
      let best = 0
      let target = null
      for (const it of list) {
        if (!(it.kind === 'sticker' || it.kind === 'screen' || it.kind === 'doc' || it.kind === 'map' || CHART_KINDS.has(it.kind))) continue
        if (DECOR_LAYERS.has(it.layer)) continue
        const b = itemBox(it, W, H)
        if (b.w * b.h > best) {
          best = b.w * b.h
          target = it
        }
      }
      return target
    }
    const refNum = (raw) => (typeof raw === 'number' || (typeof raw === 'string' && /^\d+$/.test(raw)) ? Number(raw) : null)
    shots.forEach((shot, i) => {
      const T = TRANS[shot.trans]
      if (shot.trans !== 'zoomin' && !T.from) return
      const prev = shots[i - 1]
      const raw = shot.__from
      delete shot.__from
      if (!prev) return
      const n = refNum(raw)
      let target = n === null ? null : prev.items.find((it) => it.__key === `${i - 1}:${n}`) || null
      if (n !== null && !target) notes.push(`第 ${i + 1} 镜：from=${raw} 上一镜没有这个元件（从 0 数），${T.name}按最大的那张来`)
      if (!target) target = biggest(prev.items)
      shot.zoomFrom = target
    })
    // 这一镜里接过渡的那个元件（匹配剪的主体、画中画的屏幕、圆形展开 / 万物生长的中心）
    shots.forEach((shot, i) => {
      const T = TRANS[shot.trans]
      if (!T.to) return
      const raw = shot.__to
      delete shot.__to
      const n = refNum(raw)
      let target = n === null ? null : shot.items.find((it) => it.__key === `${i}:${n}`) || null
      if (n !== null && !target) notes.push(`第 ${i + 1} 镜：to=${raw} 这一镜没有这个元件（从 0 数）`)
      if (shot.trans === 'screen') {
        if (!target || target.kind !== 'screen') target = shot.items.find((it) => it.kind === 'screen' && it.content === 'prev') || shot.items.find((it) => it.kind === 'screen') || null
        if (!target) {
          notes.push(`第 ${i + 1} 镜：画中画拉出要这一镜有一个 screen 元件（content:"prev"），没有，改成「盖上」`)
          shot.trans = 'cover'
          return
        }
        if (target.content !== 'prev' && !target.asset) target.content = 'prev'
        // 镜头从屏幕里拉出来：屏幕从第一帧就在、不再弹一下
        target.enter = 'none'
        target.delay = 0
      }
      if (!target) target = biggest(shot.items)
      if (shot.trans === 'match' && target) {
        // 匹配剪：这一镜的主体从第一帧就在（它接的是上一镜主体的位置）
        if (target.delay > 0) notes.push(`第 ${i + 1} 镜：匹配剪的主体（第 ${target.__salt} 个元件）改成从第 0 秒就在`)
        target.delay = 0
        target.enter = 'none'
      }
      shot.transTo = target
    })
    if (!shots.length) notes.push('shots 是空的：至少给一镜（{ d, bg, cam, items }）')
    if (duration > 0 && t > duration + 0.05) notes.push(`镜头总长 ${t.toFixed(2)}s 超过场景时长 ${duration.toFixed(2)}s，超出的部分不会被渲到`)
    if (duration > 0 && t < duration - 0.3) notes.push(`镜头总长 ${t.toFixed(2)}s 比场景时长 ${duration.toFixed(2)}s 短，最后一镜会定格到结尾`)
    // 排版检查要用：画幅、每张图的比例、每张图里的人脸框（make_reel_scene 用人脸检测量的，图片坐标 0–1）
    const faces = S.assetFaces && typeof S.assetFaces === 'object' ? S.assetFaces : {}
    return { look, seed, total: t, shots, notes, safe, W, H, aspects, faces }
  }

  /** 打字 / 逐词全部露完要多久（秒，从 delay 算起）；和 revealCount 同一个口径 */
  function revealSec(it) {
    if (it.enter !== 'type' && it.enter !== 'words') return 0
    const per =
      it.enter === 'type' ? (Number(it.charSec) > 0 ? Number(it.charSec) : 0.075) : Number(it.wordSec) > 0 ? Number(it.wordSec) : 0.18
    const full = revealCount(it, 1e6)
    let k = 0
    while (k < 400 && revealCount(it, k * per) < full) k += 1
    return k * per
  }

  /** 元件自己的动画多久走完（秒，从 delay 算起）。云一直在飘、不算 */
  function animSec(it) {
    // 云一直在飘、雨一直在下：不算（不然整镜都「没停稳」）
    if (it.kind === 'cloud' || it.kind === 'rain') return 0
    let sec = it.enter === 'none' && !SELF_ANIMATED.has(it.kind) ? 0 : Math.max(Number(it.inSec) || 0, Number(it.drawSec) || 0)
    if (it.enter === 'type' || it.enter === 'words') sec = revealSec(it)
    const inSec = Number(it.inSec) || 0.26
    if (it.kind === 'tiles') {
      // 和 COMPS.tiles 同口径：一块隔 stagger 秒、每块 0.12 秒弹满
      const n = [...String(it.text || '')].length
      const stagger = it.stagger === undefined ? 1 / 15 : Math.max(0, Number(it.stagger) || 0)
      sec = Math.max(sec, Math.max(0, n - 1) * stagger + 0.12)
    } else if (it.kind === 'stamp') sec = Math.max(sec, STAMP_IMPACT + 0.16)
    else if (it.kind === 'counter') sec = Math.max(sec, 0.05 + (Number(it.rollSec) > 0 ? Number(it.rollSec) : 1.2))
    else if (it.kind === 'bars' || it.kind === 'compare') {
      const n = chartData(it).length
      const stagger = it.kind === 'compare' ? 0.15 : it.stagger === undefined ? 0.12 : Math.max(0, Number(it.stagger) || 0)
      const grow = it.kind === 'compare' ? 0.6 : Number(it.growSec) > 0 ? Number(it.growSec) : 0.5
      sec = Math.max(sec, inSec * 0.6 + Math.max(0, n - 1) * stagger + grow)
    } else if (it.kind === 'line') sec = Math.max(sec, inSec * 0.6 + (Number(it.drawSec) > 0 ? Number(it.drawSec) : 1.2))
    else if (it.kind === 'icons') {
      const n = iconsLayout(it, 1080, 1920).n
      const stagger = it.stagger === undefined ? 0.07 : Math.max(0, Number(it.stagger) || 0)
      sec = Math.max(sec, Math.max(0, n - 1) * stagger + 0.2)
    } else if (it.kind === 'map') sec = Math.max(sec, mapTimes(it).end)
    else if (it.kind === 'phrase') sec = Math.max(sec, phraseSec(it))
    else if (it.kind === 'checklist') {
      const L = checklistLayout(it, 1080, 1920)
      const ends = [...L.appear.map((a) => a + 0.3), ...L.check.filter(Number.isFinite).map((c) => c + 0.26)]
      sec = Math.max(sec, ...ends, 0)
    } else if (it.kind === 'shape') sec = Math.max(sec, shapeMorphEnd(it))
    return sec
  }

  /**
   * 这一镜「停稳」的那一刻（镜头内秒数），抽帧给模型看的就是这一张。
   * 运镜中途那一帧带运动模糊、字看着有重影 —— 模型看了以为字糊了，会去改本来没问题的东西；
   * 甩 / 推穿越那几帧整屏都是拖影，什么也看不清。
   *
   * 忙的时段：甩 / 推进来、下一镜甩 / 推出去吃掉的这一镜最后那点、聚焦的每一拍（前八成；收尾那点已经很慢、不糊）、
   * 元件入场（打字 / 逐词按全部露完算）。剩下的空档里取**最后一段**（停稳以后画面最全）靠前一点的位置；
   * 一点空档都没有（拍子一拍接一拍）就退回老口径：镜头起点 + 0.9 秒、封顶在镜尾前。
   */
  function calmAt(shot, next) {
    const d = shot.d
    const busy = []
    if (shot.trans === 'whip') busy.push([0, shot.whipSec])
    else if (shot.trans === 'push') busy.push([0, PUSH_IN_SEC])
    else if (shot.trans === 'blink' || shot.trans === 'white') busy.push([0, 0.1])
    else if (shot.trans === 'zoomin') busy.push([0, ZOOMIN_IN_SEC])
    else if (shot.trans === 'tear') busy.push([0, TEAR_SEC])
    else if (shot.trans === 'page') busy.push([0, PAGE_SEC])
    else if (TRANS[shot.trans] && TRANS[shot.trans].pair) busy.push([0, pairSecs(shot, null).in])
    if (next && next.trans === 'whip') busy.push([d - Math.min(WHIP_OUT_SEC, d * 0.5), d])
    else if (next && next.trans === 'push') busy.push([d - Math.min(PUSH_OUT_SEC, d * 0.5), d])
    else if (next && next.trans === 'zoomin') busy.push([d - Math.min(ZOOMIN_OUT_SEC, d * 0.5), d])
    else if (next && next.trans === 'page') busy.push([d - Math.min(PAGE_SEC, d * 0.5), d])
    else if (next && TRANS[next.trans] && TRANS[next.trans].pair) busy.push([d - pairSecs(next, shot).out, d])
    if (shot.focus) for (const b of shot.focus.beats) busy.push([b.at, b.at + b.dur * 0.8])
    for (const it of shot.items) {
      const sec = animSec(it)
      if (sec > 0) busy.push([it.delay || 0, (it.delay || 0) + sec])
      // 物件自己的动画：展开 / 收回、炸开那几下在动（停着的那段可以拍）
      if (it.anim && Number.isFinite(it.animAt)) {
        const A = ANIMS[it.anim]
        const hold = Number(it.animSec) > 0 ? Number(it.animSec) : A.sec
        if (it.anim === 'fan' || it.anim === 'spread') {
          busy.push([it.animAt, it.animAt + ANIM_OPEN])
          if (it.close !== false) busy.push([it.animAt + ANIM_OPEN + hold, it.animAt + ANIM_OPEN + hold + ANIM_CLOSE])
        } else if (it.anim === 'stack') busy.push([it.animAt, it.animAt + stackSchedule(hold, clamp(Math.round(Number(it.count) > 0 ? Number(it.count) : ANIM_COUNT.stack), 2, 14)).end])
        else if (it.anim === 'burst') busy.push([it.animAt, it.animAt + hold])
      }
      // 荧光笔划过、出场：划到一半 / 走到一半的那张也不要
      if (Number.isFinite(it.markAt)) busy.push([it.markAt, it.markAt + it.markSec])
      if (it.out) busy.push([it.outAt, it.outAt + it.outSec])
    }
    const lo = Math.min(0.05, d / 2)
    const hi = Math.max(lo, d - 0.05)
    busy.sort((a, b) => a[0] - b[0])
    const gaps = []
    let cur = lo
    for (const [a, b] of busy) {
      if (cur >= hi) break
      if (a > cur) gaps.push([cur, Math.min(a, hi)])
      cur = Math.max(cur, b)
    }
    if (cur < hi) gaps.push([cur, hi])
    const ok = gaps.filter(([a, b]) => b - a >= 0.1)
    const g = ok[ok.length - 1]
    let pick = g ? g[0] + Math.min(0.35, (g[1] - g[0]) / 2) : clamp(Math.min(0.9, d * 0.6), lo, hi)
    /**
     * 停稳那张不能早于最后一个元件出来：实测跟着旁白的词排的镜头，最后一句的大字在 2.13 秒进来、0.4 秒后就翻页走了，
     * 后面没有空档，「停稳」挑到了 2.04 秒 —— 模型看到的画面里根本没有那行字。
     * 这种就挑最后一个元件（含荧光笔划完）之后、下一镜的过渡开始之前；连这点时间都没有，就在它出来之后一点点（宁可有点动，也别漏掉它）。
     */
    let lastStart = 0
    let lastEnd = 0
    for (const it of shot.items) {
      if (it.kind === 'cloud' || it.kind === 'rain') continue
      const s0 = it.delay || 0
      lastStart = Math.max(lastStart, s0)
      lastEnd = Math.max(lastEnd, s0 + animSec(it))
      if (Number.isFinite(it.markAt)) {
        lastStart = Math.max(lastStart, it.markAt)
        lastEnd = Math.max(lastEnd, it.markAt + it.markSec)
      }
    }
    if (pick < lastStart && lastStart < hi) {
      const outStart =
        next && next.trans === 'whip'
          ? d - Math.min(WHIP_OUT_SEC, d * 0.5)
          : next && next.trans === 'push'
            ? d - Math.min(PUSH_OUT_SEC, d * 0.5)
            : next && next.trans === 'zoomin'
              ? d - Math.min(ZOOMIN_OUT_SEC, d * 0.5)
              : next && next.trans === 'page'
                ? d - Math.min(PAGE_SEC, d * 0.5)
                : next && TRANS[next.trans] && TRANS[next.trans].pair
                  ? d - pairSecs(next, shot).out
                  : d
      pick = clamp(Math.min(lastEnd + 0.05, outStart - 0.03), Math.min(hi, lastStart + 0.05), hi)
    }
    return pick
  }

  /**
   * 抽帧时间点（秒，场景时间）：每镜一张停稳的（calmAt），镜头多于 max 个时均匀挑、最后一镜一定在里面。
   * mount 把它写进 __mgExtra.sampleTimes：make_reel_scene 抽帧时让渲染进程按它来（autoTimes）。
   */
  function sampleTimesOf(sheet, max) {
    const m = Math.max(1, Math.round(Number(max) || 8))
    const shots = sheet.shots
    const uniq = [...new Set(shots.map((s, i) => Math.round((s.t + calmAt(s, shots[i + 1] || null)) * 100) / 100))]
    if (uniq.length <= m) return uniq
    if (m === 1) return [uniq[uniq.length - 1]]
    return [...new Set(Array.from({ length: m }, (_, k) => uniq[Math.round((k * (uniq.length - 1)) / (m - 1))]))]
  }

  /**
   * 给模型看「动起来」的样子：每镜 3 张 —— 进场（第一个元件进到一半）、运动中（动得最多的那一拍走到三成）、停稳（calmAt）。
   * 只看停稳的那一张，模型看不出东西是怎么进来的、镜头有没有冲着它推（用户：「给模型看动起来的预览」）。
   * 镜头多于 max 个时均匀挑（最后一镜一定在里面）；同一镜里挨得太近（< 0.12 秒）的合并。时间是场景时间。
   * 前两张可能带运动模糊（正常的），判断字清不清楚看 calm 那一张。
   */
  function sampleSetsOf(sheet, max) {
    const m = Math.max(1, Math.round(Number(max) || 8))
    const shots = sheet.shots
    let idx = shots.map((_, i) => i)
    if (idx.length > m) idx = m === 1 ? [idx.length - 1] : [...new Set(Array.from({ length: m }, (_, k) => Math.round((k * (shots.length - 1)) / (m - 1))))]
    return idx.map((i) => {
      const s = shots[i]
      const d = s.d
      const lo = Math.min(0.04, d / 2)
      const hi = Math.max(lo, d - 0.05)
      const calm = calmAt(s, shots[i + 1] || null)
      const r = (v) => Math.round((s.t + v) * 100) / 100
      /**
       * 大画布（一镜几组）：每组落稳的那一刻各一张（组多于三个挑头、中、尾）—— 摇到半路那张只有底的纹理，什么也看不出来；
       * 模型要看的是「镜头是不是摇到了那一组、每组的取景对不对」。落稳以后这一组的东西都进完场了才拍（不早于下一拍出发）。
       */
      if (s.board && s.focus) {
        const firsts = []
        const seen = new Set()
        for (const b of s.focus.beats) {
          if (!Number.isInteger(b.group) || seen.has(b.group)) continue
          seen.add(b.group)
          firsts.push(b)
        }
        if (firsts.length >= 2) {
          const pick = firsts.length <= 3 ? firsts : [firsts[0], firsts[Math.floor(firsts.length / 2)], firsts[firsts.length - 1]]
          const times = pick.map((b) => {
            const after = s.focus.beats.find((x) => x.at > b.at + 0.01)
            const until = after ? after.at - 0.02 : hi
            let ready = b.at + b.dur * 0.98 + 0.05
            for (const it of s.items) if (it.group === b.group && it.kind !== 'cloud' && it.kind !== 'rain') ready = Math.max(ready, (it.delay || 0) + animSec(it) + 0.05)
            return clamp(Math.min(ready, until), lo, hi)
          })
          // 最后一组用停稳的那一刻（它后面没有下一拍了）
          const lastT = Math.max(times[times.length - 1], calm)
          times[times.length - 1] = lastT
          return { shot: i, times: times.map(r), calm: r(lastT), labels: pick.map((b) => b.label) }
        }
      }
      const movers = s.items.filter((it) => it.kind !== 'cloud' && it.kind !== 'rain').sort((a, b) => a.delay - b.delay)
      const first = movers[0]
      const enter = first ? clamp(first.delay + Math.max(0.12, Math.min(animSec(first), 0.8) * 0.45), lo, hi) : clamp(d * 0.15, lo, hi)
      let mid = null
      if (s.focus && s.focus.beats.length) {
        let best = null
        for (const b of s.focus.beats) {
          const amt = Math.hypot(b.dlx, b.dly) / 2200 + Math.abs(b.dlz) + Math.abs(b.dr) / 30
          if (!best || amt > best.amt) best = { b, amt }
        }
        mid = clamp(best.b.at + best.b.dur * 0.3, lo, hi)
      } else if (movers.length > 1) {
        const it = movers[Math.floor(movers.length / 2)]
        mid = clamp(it.delay + Math.min(animSec(it), 0.8) * 0.5, lo, hi)
      } else mid = clamp(d * 0.5, lo, hi)
      // 停稳那张一定要；另外两张离已选的都隔 0.15 秒以上才要（太近的两张看着一样，白占位置）
      const picked = [calm]
      for (const t of [enter, mid]) if (picked.every((x) => Math.abs(t - x) >= 0.15)) picked.push(t)
      picked.sort((a, b) => a - b)
      return { shot: i, times: picked.map(r), calm: r(calm) }
    })
  }

  // ── 镜头变换 / 屏幕上的外框（画的时候和排版检查共用一套）──────────

  /**
   * 一层（视差倍率 rate）在镜头内 ltq 秒的变换：屏幕 = (中心 + x, y) + R(r)·s·(p − 中心 − (lx, ly))。
   * 聚焦跟拍用「看向哪」（lx / ly）：大画布按组的远近给足视差，老口径按层打折；老的匀速小运动用屏幕偏移；推镜穿越再乘一层缩放。
   * 甩镜的位移不在这里（drawShot 的 whipAt 另加）。
   */
  function layerTfOf(shot, ltq, rate, next, W, H, seed, unit) {
    let tf
    if (shot.focus) {
      const c = focusAt(shot.focus, ltq, seed, shot.index, unit || 1)
      const k = shot.board ? boardRates(rate) : focusRates(rate)
      tf = { x: 0, y: 0, s: Math.max(0.3, 1 + (c.s - 1) * k.zoom), r: c.r, lx: c.lx * k.pan, ly: c.ly * k.pan }
    } else {
      const p = clamp01(ltq / Math.max(0.05, shot.d))
      const m = CAMS[shot.cam.move].get(p, shot.cam.amount, shot.cam.dir)
      tf = { x: m.x * rate * W, y: m.y * rate * H, s: 1 + (m.s - 1) * rate, r: m.r * rate, lx: 0, ly: 0 }
    }
    const f = pushOf(shot, ltq, next)
    if (f !== 1) tf.s *= Math.max(0.2, 1 + (f - 1) * rate)
    // 第五版：希区柯克变焦（cam.dolly：远的越来越大、近的越来越小，主体那一层不变）、整镜慢慢歪（cam.roll 度）
    const pp = clamp01(ltq / Math.max(0.05, shot.d))
    if (shot.dolly) tf.s *= Math.exp(shot.dolly * E.smooth(pp) * (1 - rate) * 0.9)
    if (shot.roll) tf.r = (tf.r || 0) + shot.roll * E.smooth(pp)
    return tf
  }

  /** 层坐标里的一点在屏幕上落在哪（变换 tf，另加整屏平移 wx / wy） */
  function toScreen(tf, px, py, W, H, wx, wy) {
    const a = ((tf.r || 0) * Math.PI) / 180
    const vx = px - W / 2 - (tf.lx || 0)
    const vy = py - H / 2 - (tf.ly || 0)
    return [W / 2 + tf.x + (wx || 0) + tf.s * (vx * Math.cos(a) - vy * Math.sin(a)), H / 2 + tf.y + (wy || 0) + tf.s * (vx * Math.sin(a) + vy * Math.cos(a))]
  }

  /**
   * 元件停稳以后在屏幕上的外框（和 drawShot 同一个口径：绕元件自己的 (x, y) 转 rot + spin、放大 grow，再套镜头变换）。
   * rect 给了就量这块（元件坐标里的一块，比如贴纸上的人脸框），不给量元件本身。
   */
  function screenBoxOf(it, tf, p, W, H, rect) {
    const b = rect || itemBox(it, W, H)
    const px = W * (it.x === undefined ? 0.5 : Number(it.x))
    const py = H * (it.y === undefined ? 0.5 : Number(it.y))
    const g = 1 + (Number(it.grow) || 0) * p
    const a = (((Number(it.rot) || 0) + (Number(it.spin) || 0) * p) * Math.PI) / 180
    let x0 = Infinity
    let x1 = -Infinity
    let y0 = Infinity
    let y1 = -Infinity
    for (const [cx, cy] of [
      [b.x - b.w / 2, b.y - b.h / 2],
      [b.x + b.w / 2, b.y - b.h / 2],
      [b.x - b.w / 2, b.y + b.h / 2],
      [b.x + b.w / 2, b.y + b.h / 2]
    ]) {
      const qx = px + g * ((cx - px) * Math.cos(a) - (cy - py) * Math.sin(a))
      const qy = py + g * ((cx - px) * Math.sin(a) + (cy - py) * Math.cos(a))
      const [sx, sy] = toScreen(tf, qx, qy, W, H)
      x0 = Math.min(x0, sx)
      x1 = Math.max(x1, sx)
      y0 = Math.min(y0, sy)
      y1 = Math.max(y1, sy)
    }
    return { x0, x1, y0, y1 }
  }

  /**
   * 屏幕上兜一次的口径（drawShot 的 guardItem 和排版检查共用）：b = 元件在屏幕上的外框，ip = 进场进度。
   * 返回绕外框中心的缩放 fk 和平移 tx / ty（见 guardItem 的说明）。
   */
  function guardMath(b, W, H, safe, text, ip) {
    const none = { fk: 1, tx: 0, ty: 0 }
    const bw = b.x1 - b.x0
    const bh = b.y1 - b.y0
    if (!(bw > 1 && bh > 1)) return none
    const cxs = (b.x0 + b.x1) / 2
    const cys = (b.y0 + b.y1) / 2
    const q = clamp01(ip)
    const ipS = q * q * (3 - 2 * q)
    const wx = clamp01(1 - (Math.abs(cxs - W / 2) - W / 2) / (W * 0.3))
    const wy = clamp01(1 - (Math.abs(cys - H / 2) - H / 2) / (H * 0.3))
    const kBand = ipS * wx * wy
    const inX = clamp01(Math.min(cxs, W - cxs) / (W * 0.12))
    const kSide = ipS * inX * wy
    const kTop = ipS * inX * clamp01(cys / (H * 0.12))
    if (kBand <= 0.001 && kSide <= 0.001 && kTop <= 0.001) return none
    const lo = safe.on ? safe.top * H : -Infinity
    const hi = safe.on ? safe.bottom * H : Infinity
    const fWide = text && bw > W * 0.94 ? (W * 0.94) / bw : 1
    const fTall = safe.on && bh * fWide > hi - lo ? (hi - lo) / (bh * fWide) : 1
    const nw = bw * fWide * fTall
    const nh = bh * fWide * fTall
    let dx = 0
    let dyTop = 0
    let dyBand = 0
    if (text) {
      if (cxs - nw / 2 < W * 0.03) dx = W * 0.03 - (cxs - nw / 2)
      else if (cxs + nw / 2 > W * 0.97) dx = W * 0.97 - (cxs + nw / 2)
    }
    if (safe.on) {
      if (cys + nh / 2 > hi) dyBand = hi - (cys + nh / 2)
      else if (cys - nh / 2 < lo) dyTop = lo - (cys - nh / 2)
    }
    return { fk: (1 + (fWide - 1) * kSide) * (1 + (fTall - 1) * kBand), tx: dx * kSide, ty: dyBand * kBand + dyTop * kTop, cx: cxs, cy: cys }
  }
  /** 外框按 guardMath 兜过之后的样子 */
  function guardedBox(b, g) {
    if (!g || (g.fk === 1 && !g.tx && !g.ty)) return b
    const cx = (b.x0 + b.x1) / 2
    const cy = (b.y0 + b.y1) / 2
    const hw = ((b.x1 - b.x0) / 2) * g.fk
    const hh = ((b.y1 - b.y0) / 2) * g.fk
    return { x0: cx + g.tx - hw, x1: cx + g.tx + hw, y0: cy + g.ty - hh, y1: cy + g.ty + hh }
  }

  /** 底的出血倍数：底本身画得比画幅大一点，镜头一动就露边是最常见的「出血没留够」 */
  const BG_BLEED = 1.12

  /**
   * 镜头看得到的那一片底（底这一层的坐标，已经除掉出血放大）：画面四角反算回去。wx / wy = 甩镜的整屏平移。
   */
  function bgAreaOf(tr, W, H, wx, wy) {
    const Cx = W / 2 + tr.x + (wx || 0)
    const Cy = H / 2 + tr.y + (wy || 0)
    const a = (-(tr.r || 0) * Math.PI) / 180
    const cos = Math.cos(a)
    const sin = Math.sin(a)
    let x0 = Infinity
    let x1 = -Infinity
    let y0 = Infinity
    let y1 = -Infinity
    for (const [sx, sy] of [[0, 0], [W, 0], [0, H], [W, H]]) {
      const vx = (sx - Cx) / tr.s
      const vy = (sy - Cy) / tr.s
      const qx = W / 2 + (tr.lx + vx * cos - vy * sin) / BG_BLEED
      const qy = H / 2 + (tr.ly + vx * sin + vy * cos) / BG_BLEED
      x0 = Math.min(x0, qx)
      x1 = Math.max(x1, qx)
      y0 = Math.min(y0, qy)
      y1 = Math.max(y1, qy)
    }
    return { x0, x1, y0, y1 }
  }

  /** 这一镜的底用哪个视差倍率：大画布 = BOARD.bgZ，老口径 = 底层 0.35 */
  const bgRateOf = (shot) => (shot.board ? BOARD.bgZ : LAYERS.bg)

  /**
   * 整镜镜头走过的那一片底（照片 / 天空「填满」用）：按 1/15 秒走一遍这一镜的镜头，把看到的范围并起来。
   * 甩镜那几帧不算（甩得远，算进来照片要放得很大；甩的时候糊成一片，范围外面镜像拼着就行）。
   */
  function bgExtentOf(shot, next, W, H, seed) {
    const rate = bgRateOf(shot)
    let x0 = 0
    let y0 = 0
    let x1 = W
    let y1 = H
    const step = 1 / 15
    for (let t = 0; t <= shot.d + 1e-6; t += step) {
      const a = bgAreaOf(layerTfOf(shot, Math.min(t, shot.d), rate, next, W, H, seed, 1), W, H)
      x0 = Math.min(x0, a.x0)
      y0 = Math.min(y0, a.y0)
      x1 = Math.max(x1, a.x1)
      y1 = Math.max(y1, a.y1)
    }
    // 封顶四个画面：再大就是取景写错了（镜头飞出去很远），照片放那么大也没法看
    return { x0: Math.max(x0, -W * 2), y0: Math.max(y0, -H * 2), x1: Math.min(x1, W * 3), y1: Math.min(y1, H * 3) }
  }

  // ── 排版检查（make_reel_scene 落地前跑一遍；挂载时也跑一遍报回去）────

  /** 会挡住人脸的元件（字 + 卡片 + 数据类） */
  const COVER_KINDS = new Set(['title', 'tiles', 'sign', 'label', 'band', 'counter', 'badge', 'stamp', 'doc', 'bars', 'line', 'compare', 'icons', 'map', 'screen', 'phrase', 'checklist'])
  /** 会「字叠字」的（印章 / 徽章 / 圈注本来就是压在东西上的，不算） */
  const READ_KINDS = new Set(['title', 'tiles', 'sign', 'label', 'band', 'counter', 'phrase', 'checklist'])
  const boxArea = (b) => Math.max(0, b.x1 - b.x0) * Math.max(0, b.y1 - b.y0)
  const interArea = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0))
  /** 外框落在矩形 [l, r] × [t, b] 里的比例 */
  const fracIn = (b, l, t, r, bt) => {
    const a = boxArea(b)
    if (!(a > 1)) return 1
    return (Math.max(0, Math.min(b.x1, r) - Math.max(b.x0, l)) * Math.max(0, Math.min(b.y1, bt) - Math.max(b.y0, t))) / a
  }
  const shortText = (it) => {
    const s = it.kind === 'counter' ? counterText(it) : it.kind === 'badge' ? badgeText(it) : plainLines(it.text).join('')
    return s.length > 12 ? `${s.slice(0, 12)}…` : s
  }

  /**
   * 排版检查：每一拍镜头落稳的那一刻、落稳以后停住的那段、每个元件进完场的那一刻，按真量的外框算：
   * - cut：字被画框切掉一截（不是整个在、也不是整个出去）—— 退回；
   * - face：字 / 卡片压在人脸上（贴纸里的脸、照片底里的大脸，人脸框来自 sheet.faces）—— 退回；
   * - overlap：两段要读的字叠在一起 —— 退回；
   * - subject：字压在主体（贴纸）中间一大块 —— 提醒；
   * - caption：字压进字幕带 —— 提醒（画的时候会被挪上来）。
   * 甩镜 / 推镜穿越 / 推进物件那几帧不算（整屏在动、糊成一片）。返回 [{ what, block, shot, group, item, kind, text, at, amount, side, with }]。
   */
  function layoutReport(sheet) {
    const W = sheet.W || 1080
    const H = sheet.H || 1920
    const safe = sheet.safe || safeOf(null)
    const faces = sheet.faces || {}
    const short = Math.min(W, H)
    const inset = short * 0.015
    const top = Math.max(inset, safe.on ? safe.top * H : 0)
    const found = new Map()
    const add = (key, issue) => {
      const prev = found.get(key)
      if (!prev || (issue.amount || 0) > (prev.amount || 0)) found.set(key, issue)
    }
    const facesOf = (name) => (Array.isArray(faces[name]) ? faces[name].filter((f) => f && Number(f.w) > 0 && Number(f.h) > 0) : [])
    sheet.shots.forEach((shot, si) => {
      const next = sheet.shots[si + 1] || null
      const items = shot.items
      // 画的先后：按层、同层按顺序（后画的压在先画的上面）
      const order = new Map()
      let n = 0
      for (const layer of LAYER_KEYS) for (const it of items) if (it.layer === layer) order.set(it, n++)
      // 下一镜甩 / 推 / 推进物件进来时，这一镜最后那一小段整屏都在动：不查
      let endT = shot.d - 0.04
      if (next && next.trans === 'whip') endT = Math.min(endT, shot.d - Math.min(WHIP_OUT_SEC, shot.d * 0.5) - 0.02)
      if (next && next.trans === 'push') endT = Math.min(endT, shot.d - Math.min(PUSH_OUT_SEC, shot.d * 0.5) - 0.02)
      if (next && next.trans === 'zoomin') endT = Math.min(endT, shot.d - Math.min(ZOOMIN_OUT_SEC, shot.d * 0.5) - 0.02)
      if (next && TRANS[next.trans] && TRANS[next.trans].pair) endT = Math.min(endT, shot.d - pairSecs(next, shot).out - 0.02)
      let startT = 0
      if (shot.trans === 'whip') startT = shot.whipSec
      else if (shot.trans === 'push') startT = PUSH_IN_SEC
      else if (shot.trans === 'zoomin') startT = ZOOMIN_IN_SEC
      else if (TRANS[shot.trans] && TRANS[shot.trans].pair) startT = pairSecs(shot, null).in
      if (endT <= startT) return
      const ts = new Set([endT])
      const beats = shot.focus ? shot.focus.beats : []
      for (const b of beats) {
        ts.add(b.at + b.dur * 0.98)
        if (b.at > 0.05) ts.add(b.at - 0.02)
      }
      for (const it of items) ts.add(it.delay + Math.max(it.inSec, animSec(it)) + 0.02)
      /**
       * 镜头正在走的那几帧（一拍出发到落稳之间）不查：摇向下一组的路上，那一组的字本来就是一截一截进画的。
       * 元件进完场的那一刻要是赶上镜头在走，就留给这一拍落稳的那一刻查。
       */
      const moving = (t) => beats.some((b) => t > b.at + 0.02 && t < b.at + b.dur * 0.98 - 0.01)
      const times = [...ts].filter((t) => t >= startT && t <= endT && !moving(t)).sort((a, b) => a - b)
      const bgFaces = shot.bg.kind === 'asset' ? facesOf(shot.bg.asset) : []
      const bgExt = bgFaces.length ? bgExtentOf(shot, next, W, H, sheet.seed) : null
      for (const t of times) {
        const p = clamp01(t / Math.max(0.05, shot.d))
        const tfs = new Map()
        const tfOf = (k) => {
          if (!tfs.has(k)) tfs.set(k, layerTfOf(shot, t, k, next, W, H, sheet.seed, 1))
          return tfs.get(k)
        }
        const vis = []
        for (const it of items) {
          if (it.layer === 'bg' || it.layer === 'near' || it.kind === 'cloud' || it.kind === 'rain' || it.kind === 'arrow' || it.kind === 'mark') continue
          if (t < it.delay + Math.max(it.inSec, animSec(it)) - 1e-6) continue
          if (it.out && t >= it.outAt) continue
          const tf = tfOf(rateNumOf(it, shot.board))
          const raw = screenBoxOf(it, tf, p, W, H)
          const guard = GUARD_KINDS.has(it.kind) && it.layer !== 'over' && it.safe !== false ? guardMath(raw, W, H, safe, TEXT_KINDS.has(it.kind), 1) : null
          vis.push({ it, tf, b: guardedBox(raw, guard), at: Math.round((shot.t + t) * 100) / 100 })
        }
        // ① 切字 / 压字幕带
        for (const v of vis) {
          if (!TEXT_KINDS.has(v.it.kind)) continue
          const f = fracIn(v.b, inset, top, W - inset, H - inset)
          if (f > 0.03 && f < 0.985) {
            const side = v.b.x0 < inset ? '左' : v.b.x1 > W - inset ? '右' : v.b.y0 < top ? '上' : '下'
            add(`cut|${si}|${v.it.__key}`, { what: 'cut', block: true, shot: si, group: v.it.group, item: v.it.__salt, kind: v.it.kind, text: shortText(v.it), at: v.at, amount: Math.round((1 - f) * 100) / 100, side })
          }
          if (safe.on && f >= 0.985 && v.b.y1 > safe.bottom * H + short * 0.012) {
            add(`cap|${si}|${v.it.__key}`, { what: 'caption', block: false, shot: si, group: v.it.group, item: v.it.__salt, kind: v.it.kind, text: shortText(v.it), at: v.at, amount: Math.round(((v.b.y1 - safe.bottom * H) / H) * 100) / 100 })
          }
        }
        // ② 压脸：贴纸里的脸、照片底里的大脸
        const faceBoxes = []
        for (const s of vis) {
          if (s.it.kind !== 'sticker') continue
          const list = facesOf(s.it.asset)
          if (!list.length) continue
          const sz = stickerSize(s.it, W, H, null)
          const cx = W * (s.it.x === undefined ? 0.5 : Number(s.it.x))
          const cy = H * (s.it.y === undefined ? 0.45 : Number(s.it.y))
          for (const f of list) {
            const rect = { x: cx - sz.w / 2 + (Number(f.x) + Number(f.w) / 2) * sz.w, y: cy - sz.h / 2 + (Number(f.y) + Number(f.h) / 2) * sz.h, w: Number(f.w) * sz.w, h: Number(f.h) * sz.h }
            faceBoxes.push({ host: s.it, b: screenBoxOf(s.it, s.tf, p, W, H, rect), order: order.get(s.it) })
          }
        }
        if (bgFaces.length && bgExt) {
          const aspect = Number(sheet.aspects && sheet.aspects[shot.bg.asset]) > 0 ? Number(sheet.aspects[shot.bg.asset]) : 0.6
          const R = coverRect({ width: 1000, height: 1000 * aspect }, { x: bgExt.x0, y: bgExt.y0, w: bgExt.x1 - bgExt.x0, h: bgExt.y1 - bgExt.y0 })
          const tf = tfOf(bgRateOf(shot))
          for (const f of bgFaces) {
            // 底这一层的坐标 → 画的时候绕画面中心放大了出血倍数
            const lx = R.x + Number(f.x) * R.w
            const ly = R.y + Number(f.y) * R.h
            const corners = [[lx, ly], [lx + Number(f.w) * R.w, ly], [lx, ly + Number(f.h) * R.h], [lx + Number(f.w) * R.w, ly + Number(f.h) * R.h]].map(([qx, qy]) =>
              toScreen(tf, W / 2 + (qx - W / 2) * BG_BLEED, H / 2 + (qy - H / 2) * BG_BLEED, W, H)
            )
            const b = { x0: Math.min(...corners.map((c) => c[0])), x1: Math.max(...corners.map((c) => c[0])), y0: Math.min(...corners.map((c) => c[1])), y1: Math.max(...corners.map((c) => c[1])) }
            // 照片里的小脸（人群）不算：只管在画面里占得够大的
            if (boxArea(b) >= W * H * 0.012 && fracIn(b, 0, 0, W, H) > 0.5) faceBoxes.push({ host: null, b, order: -1 })
          }
        }
        for (const fb of faceBoxes) {
          const fa = boxArea(fb.b)
          if (!(fa > 1)) continue
          for (const v of vis) {
            if (v.it === fb.host || !COVER_KINDS.has(v.it.kind)) continue
            if ((order.get(v.it) ?? 0) < fb.order) continue
            const ov = interArea(fb.b, v.b) / fa
            const cx = (fb.b.x0 + fb.b.x1) / 2
            const cy = (fb.b.y0 + fb.b.y1) / 2
            const center = cx > v.b.x0 && cx < v.b.x1 && cy > v.b.y0 && cy < v.b.y1
            if (ov > (fb.host ? 0.12 : 0.25) || center) {
              add(`face|${si}|${v.it.__key}|${fb.host ? fb.host.__key : 'bg'}`, {
                what: 'face', block: true, shot: si, group: v.it.group, item: v.it.__salt, kind: v.it.kind, text: shortText(v.it), at: v.at,
                amount: Math.round(Math.max(ov, center ? 0.5 : 0) * 100) / 100, with: fb.host ? `sticker「${fb.host.asset}」的脸` : `底图「${shot.bg.asset}」里的人脸`
              })
            }
          }
        }
        // ③ 字叠字、④ 字压主体
        for (let a = 0; a < vis.length; a += 1) {
          const A = vis[a]
          for (let b = a + 1; b < vis.length; b += 1) {
            const B = vis[b]
            if (READ_KINDS.has(A.it.kind) && READ_KINDS.has(B.it.kind)) {
              const ov = interArea(A.b, B.b) / Math.max(1, Math.min(boxArea(A.b), boxArea(B.b)))
              if (ov > 0.18) {
                add(`ovl|${si}|${A.it.__key}|${B.it.__key}`, { what: 'overlap', block: true, shot: si, group: B.it.group, item: B.it.__salt, kind: B.it.kind, text: shortText(B.it), at: B.at, amount: Math.round(ov * 100) / 100, with: `${A.it.kind}「${shortText(A.it)}」` })
              }
            }
            for (const [S, T] of [[A, B], [B, A]]) {
              if (S.it.kind !== 'sticker' || !READ_KINDS.has(T.it.kind)) continue
              if ((order.get(T.it) ?? 0) < (order.get(S.it) ?? 0)) continue
              const w = S.b.x1 - S.b.x0
              const h = S.b.y1 - S.b.y0
              const core = { x0: S.b.x0 + w * 0.15, x1: S.b.x1 - w * 0.15, y0: S.b.y0 + h * 0.15, y1: S.b.y1 - h * 0.15 }
              const ov = interArea(core, T.b) / Math.max(1, boxArea(T.b))
              if (ov > 0.3) add(`sub|${si}|${T.it.__key}|${S.it.__key}`, { what: 'subject', block: false, shot: si, group: T.it.group, item: T.it.__salt, kind: T.it.kind, text: shortText(T.it), at: T.at, amount: Math.round(ov * 100) / 100, with: `sticker「${S.it.asset}」` })
            }
          }
        }
      }
    })
    return [...found.values()].sort((a, b) => a.shot - b.shot || a.at - b.at)
  }

  // ── 自动音效（场景本身登记 MG.sfx，渲染完由程序合成进视频）──────

  /**
   * 事件 → 音效：[音效 id, 相对增益 dB, 优先级]。id 都在运行时的音效库里（list_sfx 能查）。
   * 优先级用在「挤在一起的时候留谁」：过渡 5 > 印章 4 > 数字滚动 / 荧光笔 / 撒钱 3 > 入场 2 > 陪衬 1。
   */
  const SFX = {
    pop: ['pop', 0, 2],
    fly: ['whoosh', -2, 2],
    rise: ['whoosh-up', -3, 2],
    blur: ['whoosh-soft', -4, 1],
    type: ['keyboard', -6, 2],
    words: ['swipe-text', -4, 2],
    tiles: ['popup', -2, 2],
    tap: ['tap', -6, 1],
    stamp: ['stamp', 2, 4],
    counter: ['number-roll', -4, 3],
    line: ['whoosh-soft', -4, 1],
    badge: ['pop', -2, 2],
    map: ['whoosh-soft', -4, 1],
    pin: ['pop', -5, 1],
    doc: ['page', -2, 2],
    mark: ['swipe', -3, 3],
    arrow: ['swipe', -4, 2],
    coins: ['coin-rain', -2, 3],
    bills: ['cash', -3, 3],
    confetti: ['sparkle', -6, 2],
    icons: ['popup', -3, 2],
    exit: ['whoosh-soft', -4, 1],
    drop: ['whoosh-down', -4, 1],
    peel: ['page', -5, 1],
    whip: ['whip', 0, 5],
    pan: ['whoosh-soft', -5, 1],
    push: ['zoom', -1, 5],
    zoomin: ['zoom', -1, 5],
    blink: ['snap', -2, 5],
    white: ['shutter', -3, 5],
    tear: ['page', -1, 5],
    page: ['page', -1, 5],
    // 第五版：两镜合成的过渡（音效落在切点上；whoosh 一类运行时自己提前起声）
    through: ['zoom', -1, 5],
    pass: ['flyby', -3, 5],
    defocus: ['whoosh-soft', -2, 5],
    match: ['whoosh-soft', -5, 4],
    screen: ['zoom-out', -2, 5],
    slice: ['swipe', -2, 5],
    shatter: ['ice-break', -4, 5],
    grow: ['whoosh-up', -3, 5],
    cover: ['whoosh-cloth', -3, 5],
    iris: ['reveal', -6, 5],
    spin: ['whip', -1, 5],
    cloud: ['whoosh-soft', -1, 5],
    blocks: ['swipe', -2, 5],
    glitch: ['glitch-cut', -3, 5],
    leak: ['light-sweep', -4, 5],
    flip: ['page', -2, 5],
    // 第六版：动态排版的形状过渡
    dot: ['reveal', -5, 5],
    bloom: ['whoosh-up', -4, 5],
    slide: ['swipe', -2, 5],
    liquid: ['pour', -3, 5],
    // 第七版：负片闪 / 老电视切台 / 开灯 / 鼓成球 / 卷帘门 / 舞台幕布
    negative: ['glitch-cut', -4, 5],
    tv: ['glitch-cut', -2, 5],
    lights: ['light-sweep', -6, 5],
    sphere: ['whoosh-up', -4, 5],
    shutter: ['whoosh-cloth', -3, 5],
    curtain: ['whoosh-cloth', -2, 5],
    // 第六版：动态排版的元件（逐词出现是轻的一声「划入」，打勾「咔哒」、打叉「错误」、心跳、钟表滴答、形状变形）
    phrase: ['swipe-text', -8, 1],
    'phrase:big': ['tap', -9, 1],
    check: ['toggle', -5, 2],
    cross: ['error', -7, 2],
    'sym:heart': ['heartbeat', -6, 2],
    'sym:clock': ['clock', -9, 1],
    'sym:draw': ['swipe', -6, 2],
    morph: ['swipe', -7, 1],
    'in:grow': ['pop', -3, 2],
    // 第五版：入场（键名带 in: 前缀，和出场 / 过渡里同名的事件分开）；砸下 / 掉落的音效落在落地那一下
    'in:drop': ['thud', -5, 2],
    'in:slam': ['title-hit', -3, 3],
    'in:spin': ['whoosh', -4, 2],
    'in:flip': ['swipe', -4, 2],
    'in:unfold': ['page', -5, 2],
    'in:swing': ['whoosh-cloth', -7, 1],
    'in:slide': ['swipe', -3, 2],
    'in:zoom': ['whoosh-up', -4, 2],
    'in:bounce': ['pop', -2, 2],
    'in:wipe': ['swipe-text', -5, 2],
    'in:deal': ['swipe', -5, 2],
    'in:stick': ['tap', -2, 2],
    'in:iris': ['whoosh-soft', -5, 1],
    'in:emerge': ['whoosh-up', -5, 2],
    'in:glitch': ['glitch', -5, 2],
    'in:develop': ['shutter', -5, 2],
    'in:scatter': ['whoosh', -4, 2],
    // 第五版：物件自己的动画
    'anim:fan': ['swipe', -4, 2],
    'anim:spread': ['swipe', -4, 2],
    'anim:stack': ['tap', -6, 1],
    'anim:burst': ['poof', -3, 3],
    'anim:shine': ['bling', -7, 2],
    'anim:sparkle': ['sparkle', -9, 1],
    'anim:pulse': ['heartbeat', -7, 1],
    'anim:shake': ['wobble', -9, 1],
    'anim:cross': ['flyby', -6, 2],
    'anim:ring': ['notify-soft', -9, 1]
  }
  /** 整体音量（dB）：音效是给口播垫的，压在人声下面 */
  const SFX_GAIN = -8

  /**
   * 按入场 / 出场 / 过渡自动配音效（纯函数，离线自检直接调）：pop 配「啵」、飞入配 whoosh、甩镜配风声、打字配键盘、印章配「砰」……
   * 挤在一起的按优先级留：两个音效至少隔 0.12 秒（rich 0.08）、一秒最多 4 个（rich 6、sparse 只留重点）。
   * opts.sfx：false / 'off' 关、'sparse' 只留重点、'rich' 多一点、不给 = 正常；opts.sfxGain 整体音量（默认 -8 dB）。
   * 元件上 sfx:false 不出声、sfx:'音效id' 换成自己的。返回 [{ id, at, gain, pan, dur?, prio, why }]（at 是场景时间）。
   */
  function sfxPlan(sheet, opts) {
    const o = opts || {}
    const mode = o.sfx === false || o.sfx === 'off' || o.sfx === 'none' ? 'off' : o.sfx === 'sparse' || o.sfx === 'rich' ? o.sfx : 'normal'
    if (mode === 'off') return []
    const base = Number.isFinite(Number(o.sfxGain)) && o.sfxGain !== null && o.sfxGain !== '' ? clamp(Number(o.sfxGain), -30, 6) : SFX_GAIN
    const total = sheet.total
    const cues = []
    const add = (key, at, why, extra) => {
      const s = SFX[key]
      const x = extra || {}
      const id = x.id || (s && s[0])
      if (!id || !(at >= 0) || at > total - 0.02) return
      cues.push({ id, at, gain: base + (s ? s[1] : 0) + (x.gain || 0), pan: x.pan || 0, ...(x.dur ? { dur: x.dur } : {}), prio: x.prio || (s ? s[2] : 2), why })
    }
    for (const shot of sheet.shots) {
      if (shot.index > 0 && shot.trans !== 'cut' && SFX[shot.trans]) add(shot.trans, shot.t, `第 ${shot.index + 1} 镜·${TRANS[shot.trans].name}`)
      // 大画布：镜头摇到下一组（走得远的那一记）配一声轻的风声，峰值落在起步后一点
      if (shot.board && shot.focus) {
        for (const b of shot.focus.beats) {
          if ((b.far || 0) >= 0.6 && b.at > 0.05) add('pan', shot.t + b.at + Math.min(0.12, b.dur * 0.15), `第 ${shot.index + 1} 镜·摇到${b.label}`)
        }
      }
      for (const it of shot.items) {
        if (it.sfx === false || it.sfx === 'none') continue
        const at = shot.t + (it.delay || 0)
        const pan = clamp(((it.x === undefined ? 0.5 : Number(it.x) || 0.5) - 0.5) * 0.8, -0.5, 0.5)
        const custom = typeof it.sfx === 'string' && it.sfx.trim() ? { id: it.sfx.trim() } : null
        const why = `第 ${shot.index + 1} 镜·${COMPS[it.kind].name}`
        const enterKey =
          it.enter === 'type'
            ? 'type'
            : it.enter === 'words'
              ? 'words'
              : it.enter !== 'none' && SFX[`in:${it.enter}`]
                ? `in:${it.enter}`
                : it.enter !== 'none' && SFX[it.enter]
                  ? it.enter
                  : null
        const main = (key, t, extra) => add(key, t, why, Object.assign({ pan }, extra || {}, custom || {}))
        if (it.kind === 'tiles' || it.kind === 'icons') main(it.kind, at)
        else if (it.kind === 'phrase') {
          // 动态排版：整句一声轻的「划入」，大号词再各一下轻点（口播里压得很低，跟着词的节奏）
          const words = phraseLines(it.text).flatMap((l) => l.words)
          const times = phraseTimes(it, words.length)
          const lag = it.box ? 0.14 : 0
          main('phrase', at + lag)
          words.forEach((w, k) => {
            if (k > 0 && w.tier === 'big') add('phrase:big', at + times[k] + lag + 0.05, why, { pan })
          })
        } else if (it.kind === 'checklist') {
          const L = checklistLayout(it, 1080, 1920)
          L.appear.forEach((a) => add('tap', at + a + 0.05, why, { pan }))
          L.rows.forEach((r, k) => {
            if (r.state !== 'empty' && Number.isFinite(L.check[k])) add(r.state === 'cross' ? 'cross' : 'check', at + L.check[k] + 0.04, `${why}·${r.state === 'cross' ? '打叉' : '打勾'}`, { pan })
          })
        } else if (it.kind === 'symbol') {
          if (enterKey) main(enterKey, at)
          const inEnd = at + (it.inSec || 0.3)
          if (it.symbol === 'heart' || it.symbol === undefined) add('sym:heart', inEnd + 0.05, `${why}·心跳`, { pan })
          else if (it.symbol === 'clock') add('sym:clock', inEnd, `${why}·滴答`, { pan })
          else if (it.symbol === 'check' || it.symbol === 'cross') add(it.symbol === 'check' ? 'check' : 'cross', at + (it.drawSec || 0.45) * 0.4, `${why}·${it.symbol === 'check' ? '打勾' : '打叉'}`, { pan })
        } else if (it.kind === 'shape') {
          if (enterKey && !DECOR_LAYERS.has(it.layer)) main(enterKey, at)
          if (it.morph && typeof it.morph === 'object') {
            const m = it.morph
            add('morph', at + (Number(m.at) >= 0 && m.at !== null && m.at !== '' ? Number(m.at) : 0.5), `${why}·变形`, { pan })
          }
        } else if (it.kind === 'stamp') main('stamp', at + STAMP_IMPACT - 0.01)
        else if (it.kind === 'counter') {
          if (enterKey) add(enterKey, at, why, { pan })
          main('counter', at + 0.05, { dur: Number(it.rollSec) > 0 ? Number(it.rollSec) : 1.2 })
        } else if (it.kind === 'bars' || it.kind === 'compare') {
          if (enterKey) main(enterKey, at)
          const n = chartData(it).length
          const stagger = it.kind === 'compare' ? 0.15 : it.stagger === undefined ? 0.12 : Number(it.stagger) || 0
          for (let k = 0; k < n; k += 1) add('tap', at + (it.inSec || 0.26) * 0.6 + k * stagger, why, { pan })
        } else if (it.kind === 'line') {
          if (enterKey) main(enterKey, at)
          add('line', at + (it.inSec || 0.26) * 0.6, why, { pan })
        } else if (it.kind === 'map') {
          main('map', at)
          const mt = mapTimes(it)
          mt.pins.forEach((x) => add('pin', at + x, why, { pan }))
        } else if (it.kind === 'doc') main('doc', at)
        else if (it.kind === 'mark' || it.kind === 'arrow') main(it.kind, at)
        else if (it.kind === 'rain') {
          const what = RAIN_KINDS.includes(it.what) ? it.what : 'bills'
          main(what === 'asset' ? 'blur' : what, at)
        } else if (it.kind === 'badge') main('badge', at)
        else if (it.kind === 'cloud' || it.kind === 'sign') {
          if (custom) main('pop', at)
        } else if (enterKey) {
          const dur = it.enter === 'type' ? Math.max(0.2, revealSec(it)) : 0
          // 砸下 / 掉落：响在落地那一下
          const hitAt = ENTER_HIT[it.enter] ? (it.inSec || 0.3) * ENTER_HIT[it.enter] : 0
          main(enterKey, at + hitAt, dur ? { dur } : null)
        }
        // 物件自己的动画：展开 / 收回、炸开、扫光、横穿……
        if (it.anim && Number.isFinite(it.animAt) && SFX[`anim:${it.anim}`]) {
          const key = `anim:${it.anim}`
          const a0 = shot.t + it.animAt
          const hold = Number(it.animSec) > 0 ? Number(it.animSec) : ANIMS[it.anim].sec
          const label = `${why}·${ANIMS[it.anim].name}`
          if (it.anim === 'stack') {
            const n = clamp(Math.round(Number(it.count) > 0 ? Number(it.count) : ANIM_COUNT.stack), 2, 14)
            const timing = stackSchedule(hold, n)
            for (let k = 1; k < n; k += 1) add(key, a0 + (k - 1) * timing.stagger + timing.fall * 0.72, label, { pan })
          } else if (it.anim === 'cross') add(key, a0 + (Number(it.__crossSec) || 2) * 0.45, label, { pan })
          else {
            add(key, a0, label, { pan })
            if ((it.anim === 'fan' || it.anim === 'spread') && it.close !== false) add(key, a0 + ANIM_OPEN + hold, `${label}·收`, { pan, gain: -3 })
          }
        }
        if (Number.isFinite(it.markAt)) add('mark', shot.t + it.markAt, `${why}·荧光笔`, { pan })
        // 淡出、虚化退后不出声（退后是给下一句让位，下一句自己有声音）
        if (it.out && it.out !== 'fade' && it.out !== 'recede') add(it.out === 'drop' ? 'drop' : it.out === 'peel' ? 'peel' : 'exit', shot.t + it.outAt, `${why}·${EXITS[it.out].name}`, { pan })
      }
    }
    cues.sort((a, b) => a.at - b.at || b.prio - a.prio)
    const gap = mode === 'rich' ? 0.08 : 0.12
    const perSec = mode === 'rich' ? 6 : mode === 'sparse' ? 2 : 4
    // ① 挨得太近的留优先级高的（一样高留先来的）
    const kept = []
    for (const c of mode === 'sparse' ? cues.filter((x) => x.prio >= 3) : cues) {
      const last = kept[kept.length - 1]
      if (last && c.at - last.at < gap) {
        if (c.prio > last.prio) kept[kept.length - 1] = c
        continue
      }
      kept.push(c)
    }
    // ② 一秒里太多的，从优先级最低的（一样低丢后来的）开始丢
    const out = []
    for (const c of kept) {
      out.push(c)
      const win = out.filter((x) => x.at > c.at - 1 + 1e-9)
      if (win.length > perSec) {
        let worst = win[0]
        for (const x of win) if (x.prio < worst.prio || (x.prio === worst.prio && x.at > worst.at)) worst = x
        out.splice(out.indexOf(worst), 1)
      }
    }
    return out.map((c) => ({ ...c, at: Math.round(c.at * 1000) / 1000, gain: Math.round(c.gain * 10) / 10, pan: Math.round(c.pan * 100) / 100 }))
  }

  // ── 挂载 ────────────────────────────────────────────────────────

  function mount(params, embedded) {
    const pending = []
    const P = params || {}
    const cfg = embedded || (window.MG && MG.config) || { width: 1080, height: 1920, fps: 30, duration: 5 }
    const W = Math.max(2, Math.round(cfg.width))
    const H = Math.max(2, Math.round(cfg.height))
    const fps = Number(cfg.fps) > 0 ? Number(cfg.fps) : 30
    /**
     * 一拍几：动画按 1/koma 秒取整（参考片是 15fps 放在 30 的容器里）。0 = 每帧都动。
     * 不写按配色档：动态排版那一路是 60fps 平滑的（koma 0），其余默认一拍二（15）。
     */
    const lookDef = LOOKS[canonicalLook(P.look)]
    const koma = P.koma === 0 ? 0 : Number(P.koma) > 0 ? Math.round(Number(P.koma)) : lookDef.koma === 0 ? 0 : 15
    const animFps = koma > 0 ? koma : fps
    // 量字用的画布要在排镜头之前就位：取景外框按真宽算（字体都是系统字体，不用等加载）
    try {
      const mcv = document.createElement('canvas')
      setMeasure(mcv && typeof mcv.getContext === 'function' ? mcv.getContext('2d') : null)
    } catch (err) {
      setMeasure(null)
    }
    const sheet = plan(Object.assign({}, P, { duration: cfg.duration, width: W, height: H }))
    /** 画面短边 / 1080：px@1080 的参数（wiggle）按这个折算 */
    const unit = Math.min(W, H) / 1080
    const look = LOOKS[sheet.look]
    const seed = sheet.seed
    const smearAmt = P.smear === undefined ? 0.9 : Math.max(0, Number(P.smear) || 0)
    const warn = (msg) => {
      if (window.MG && typeof MG.warn === 'function') MG.warn(msg)
    }
    for (const note of sheet.notes) warn(`图文片场景：${note}`)

    // ── 素材：所有 asset 名字先加载好（MG.delay 保证第一帧之前就绪） ──
    const images = {}
    const wanted = new Set()
    /** 哪几个素材名是视频（第五版起图片、视频都能进 make_reel_scene）：它们不走 <img>，见下面的 clips */
    const videoKeys = new Set((Array.isArray(P.videoAssets) ? P.videoAssets : []).map(String))
    /**
     * 第七版：一个元件 / 底用到的所有素材名（换图 swap、字里填的画面 fill、抠出来盖在字上的前景 front、破框用的抠像 __front）。
     * 加载、调色、视频解码槽都按这一份走，漏一个就是那一处画兜底。
     */
    const itemKeys = (it) => [it.asset, it.__fillKey, it.__front, ...(it.__swap || []).map((x) => x.asset)].filter(Boolean).map(String)
    const bgKeysOf = (bg) => [
      bg.kind === 'asset' ? bg.asset : '',
      bg.__front,
      ...(bg.swap || []).flatMap((x) => [x.kind === 'asset' ? x.asset : '', x.__front])
    ].filter(Boolean).map(String)
    for (const shot of sheet.shots) {
      for (const k of bgKeysOf(shot.bg)) wanted.add(k)
      // 深度 PNG 是派生素材，不在 bg.asset / item.asset 里，但 grow 要读它的 R 通道
      if (shot.bg.__depthAsset) wanted.add(String(shot.bg.__depthAsset))
      for (const it of shot.items) for (const k of itemKeys(it)) wanted.add(k)
    }
    /**
     * 视频素材：**每条视频最多两个 <video>**，轮流分给用到它的镜头（第 1、3、5… 次用一个，第 2、4… 次用另一个）——
     * 相邻两镜都用同一条时，切换那一下两镜同时在画、各要各的时间，一个元素顾不过来。
     * 以前是每一镜单独一个、开场全建好全预载：二十镜都用 4K 素材就是二十路解码同时占着内存。
     *
     * 运行时每帧按 (T - data-start) 对齐 currentTime 并等 seeked（runtime.js 的 syncVideos），
     * 所以每帧先把 data-start 换成「这个元素这会儿负责的那一镜」的起点（syncClipSlots，登记在 MG.onFrame：
     * 它在运行时对齐视频之前跑）：那一镜正在放 → 从它的起点算；还没到 → 停在第 0 帧等着，切进来从头播。
     * 元素本身藏起来，画面照旧画在 canvas 上（drawImage 认 <video>）；width / height 设成视频原尺寸，「填满」裁切按它算。
     * 一个元素负责的镜头都过去半秒就释放（去掉 src 再 load，解码器和缓冲才真放掉），后面每帧不再 seek 它。
     */
    const clips = new Map()
    const usesByKey = new Map()
    /**
     * 一条视频在一镜里从哪一刻开始播（场景时间）：当底 = 镜头起点 − bg.in；当元件（贴纸 / 屏幕里）= 它出现的那一刻 − in。
     * in = 从视频的第几秒开始播（第五版），loop:true 放完从头接着放。
     */
    for (const shot of sheet.shots) {
      const keys = new Map()
      // 底的视频和它抠出来的前景（bg.front 的透明视频）、换上来的底：都从镜头起点按 bg.in 对齐 —— 前景和底一帧不差
      const bgIn = Number(shot.bg.in) > 0 ? Number(shot.bg.in) : 0
      const bgStart = { start: shot.t - bgIn, loop: shot.bg.loop === true }
      /**
       * 抠出来的透明视频（make_reel_scene 用 AI 视频抠像从原视频的第 __frontFrom 秒抠起）：
       * 它的第 0 秒 = 原视频的第 __frontFrom 秒，所以起点往后挪这么多，和原视频一帧不差。
       */
      const frontStart = (base, inSec, from) => ({ start: base - Math.max(0, inSec - (Number(from) > 0 ? Number(from) : 0)), loop: false })
      for (const bgKey of bgKeysOf(shot.bg)) {
        if (!videoKeys.has(bgKey) || keys.has(bgKey)) continue
        const isFront = bgKey === String(shot.bg.__front || '') || (shot.bg.swap || []).some((x) => bgKey === String(x.__front || ''))
        keys.set(bgKey, isFront ? frontStart(shot.t, bgIn, shot.bg.__frontFrom) : bgStart)
      }
      for (const it of shot.items) {
        const itIn = Number(it.in) > 0 ? Number(it.in) : 0
        const base = shot.t + (Number(it.delay) || 0)
        for (const key of itemKeys(it)) {
          if (!videoKeys.has(key) || keys.has(key)) continue
          keys.set(key, key === String(it.__front || '') ? frontStart(base, itIn, it.__frontFrom) : { start: base - itIn, loop: it.loop === true })
        }
      }
      for (const [key, u] of keys) {
        const list = usesByKey.get(key) || []
        const nextShot = sheet.shots[shot.index + 1] || null
        const hold = nextShot && TRANS[nextShot.trans] && TRANS[nextShot.trans].pair ? pairSecs(nextShot, shot).in : 0
        list.push({ shot, t0: shot.t, end: shot.end, hold, start: u.start, loop: u.loop })
        usesByKey.set(key, list)
      }
    }
    /**
     * 第七版：要逐帧读像素的视频（贴纸上抠绿幕 / 黑底、只留一种颜色、剪影、沿轮廓的同心环）按 CORS 加载 ——
     * kb-media 带 Access-Control-Allow-Origin，不加 crossOrigin 的视频画进 canvas 以后读不了像素。
     */
    const pixelVideo = new Set()
    for (const shot of sheet.shots) {
      for (const it of shot.items) {
        const key = it.asset ? String(it.asset) : ''
        if (key && videoKeys.has(key) && ((it.__treat && it.__treat !== 'none') || it.backdrop || it.rim || it.fade)) pixelVideo.add(key)
      }
    }
    /** 两镜合成的过渡里前后两镜同时在画：上一镜的视频只保留到下一镜的「进」半走完；普通硬切不额外占解码器 */
    const slots = []
    for (const [key, used] of usesByKey) {
      const url = window.MG && typeof MG.asset === 'function' ? MG.asset(key) : ''
      if (!url) continue
      for (let lane = 0; lane < Math.min(2, used.length); lane += 1) {
        const uses = used.filter((_, i) => i % 2 === lane)
        const v = document.createElement('video')
        if (pixelVideo.has(key)) v.crossOrigin = 'anonymous'
        v.muted = true
        v.playsInline = true
        v.preload = 'auto'
        v.loop = Boolean(uses[0].loop)
        v.dataset.start = String(uses[0].start)
        v.style.cssText = 'position:absolute;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none'
        const slot = { key, v, uses, end: Math.max(...uses.map((u) => u.end + u.hold)), released: false }
        const done = new Promise((resolve) => {
          v.addEventListener(
            'loadeddata',
            () => {
              v.width = v.videoWidth || W
              v.height = v.videoHeight || H
              for (const u of uses) clips.set(`${u.shot.index}|${key}`, v)
              resolve(null)
            },
            { once: true }
          )
          v.addEventListener(
            'error',
            () => {
              // 释放时去掉 src 引起的不算
              if (!slot.released) warn(`图文片场景：视频素材「${key}」加载失败（第 ${uses.map((u) => u.shot.index + 1).join('、')} 镜），这几处用程序生成的兜底`)
              resolve(null)
            },
            { once: true }
          )
        })
        v.src = url
        document.body.appendChild(v)
        slots.push(slot)
        if(embedded)pending.push(done)
      else if (window.MG && typeof MG.delay === 'function') MG.delay(done)
      }
    }
    /**
     * 每个视频元素换到它这会儿负责的那一镜：正在放的那一镜 → 两镜合成过渡里还在画的上一镜 → 下一个要放的（停在第 0 帧等着）。
     * 普通硬切在切点上就把元素换给下次使用；最后一次用完（含过渡余量）半秒后释放。时间只会往前走（运行时不支持往回跳）。
     */
    function syncClipSlots(t) {
      for (const slot of slots) {
        if (slot.released) continue
        const use =
          slot.uses.find((u) => t >= u.t0 && t < u.end) ||
          slot.uses.find((u) => u.hold > 0 && t >= u.end && t < u.end + u.hold) ||
          slot.uses.find((u) => t < u.end)
        if (use) {
          /**
           * 过了切点还在两镜合成里：上一镜逻辑时间已经钉在末帧，视频播放头也必须钉住。
           * runtime 按 sourceTime = T - data-start seek，所以令 data-start = T - 切点那一刻的 sourceTime；每帧更新 start，target 就恒定。
           */
          const holding = use.hold > 0 && t >= use.end
          const frozenSource = use.end - use.start
          const start = String(holding ? t - frozenSource : use.start)
          if (slot.v.dataset.start !== start) slot.v.dataset.start = start
          if (slot.v.loop !== use.loop) slot.v.loop = use.loop
          continue
        }
        if (t <= slot.end + 0.5) continue
        slot.released = true
        for (const u of slot.uses) clips.delete(`${u.shot.index}|${slot.key}`)
        const v = slot.v
        if (typeof v.pause === 'function') v.pause()
        if (typeof v.removeAttribute === 'function') v.removeAttribute('src')
        if (typeof v.load === 'function') v.load()
        v.remove()
      }
    }
    if (slots.length && window.MG && typeof MG.onFrame === 'function') MG.onFrame((t) => syncClipSlots(t))
    /**
     * 统一调色：每张图要做哪几种（底 / 贴纸各按自己的 __treat），图加载好之后每种做一次（像素处理，见 gradePixels），
     * 渲染时直接拿做好的那张 —— 每帧套 CSS filter 又慢、又不保证每台机器一样。
     * 要读像素（调色、模切边）的图按 CORS 加载（kb-media 带 Access-Control-Allow-Origin），读不了就退回原图。
     */
    const treatsOf = new Map()
    const pixelKeys = new Set()
    const needTreat = (key, treat) => {
      if (!key || !treat || treat === 'none') return
      const set = treatsOf.get(key) || new Set()
      set.add(treat)
      treatsOf.set(key, set)
      pixelKeys.add(key)
    }
    for (const shot of sheet.shots) {
      if (shot.bg.kind === 'asset' && shot.bg.asset) needTreat(String(shot.bg.asset), shot.bg.__treat)
      // 抠出来的前景和底同一种调色（不然字上面那块人和后面的照片色调对不上）
      if (shot.bg.__front) needTreat(String(shot.bg.__front), shot.bg.__treat)
      for (const sw of shot.bg.swap || []) {
        const k = sw.kind === 'asset' ? sw.asset : ''
        if (k) needTreat(String(k), sw.__treat)
        if (sw.__front) needTreat(String(sw.__front), k ? sw.__treat : shot.bg.__treat)
      }
      if (shot.bg.__depthAsset) pixelKeys.add(String(shot.bg.__depthAsset))
      for (const it of shot.items) {
        if (it.asset) needTreat(String(it.asset), it.__treat)
        for (const sw of it.__swap || []) needTreat(String(sw.asset), it.__treat)
        if (it.__front) needTreat(String(it.__front), it.__treat)
        // 要读透明度的：模切白边、轮廓光、沿轮廓的同心环、边缘融进底、排线只画在物件里面
        if (it.kind === 'sticker' && (it.__cut > 0 || it.backdrop || it.rim || it.scribble || it.fade || it.mirror)) {
          for (const k of [it.asset, ...(it.__swap || []).map((x) => x.asset)]) if (k) pixelKeys.add(String(k))
        }
      }
    }
    const variants = new Map()
    /** 一种调色做一张（最多 830 万像素 ≈ 4K，大于这个先等比缩：每帧画的都比它小） */
    function buildVariant(key, im, treat) {
      try {
        let w = im.naturalWidth || im.width
        let h = im.naturalHeight || im.height
        if (!(w > 0 && h > 0)) return
        const cap = 8.3e6
        if (w * h > cap) {
          const k = Math.sqrt(cap / (w * h))
          w = Math.max(1, Math.round(w * k))
          h = Math.max(1, Math.round(h * k))
        }
        const c = document.createElement('canvas')
        c.width = w
        c.height = h
        const x = c.getContext('2d', { willReadFrequently: true })
        x.drawImage(im, 0, 0, w, h)
        const data = x.getImageData(0, 0, w, h)
        gradePixels(data.data, w, h, treat, look, seed)
        x.putImageData(data, 0, 0)
        variants.set(`${key}|${treat}`, c)
      } catch (err) {
        warn(`图文片场景：素材「${key}」的调色（${TREATS[treat] ? TREATS[treat].name : treat}）没做成，用原图（${(err && err.message) || err}）`)
      }
    }
    for (const key of wanted) {
      if(embedded){
        const image=embedded.images.get(String(key))
        if(!image)throw Error('图文片缺少素材 '+key)
        images[key]=image
        for(const treat of treatsOf.get(key)||[])buildVariant(key,image,treat)
        continue
      }
      const url = window.MG && typeof MG.asset === 'function' ? MG.asset(key) : ''
      if (!url) {
        warn(`图文片场景：素材「${key}」没声明（make_reel_scene 的 assets 里加上），这一处会用程序生成的兜底`)
        continue
      }
      if (videoKeys.has(key)) continue
      const load = (cors) =>
        new Promise((resolve) => {
          const im = new Image()
          if (cors) im.crossOrigin = 'anonymous'
          im.onload = () => resolve(im)
          im.onerror = () => resolve(null)
          im.src = url
        })
      const done = (async () => {
        let im = pixelKeys.has(key) ? await load(true) : null
        if (!im) im = await load(false)
        if (!im) {
          warn(`图文片场景：素材「${key}」加载失败`)
          return
        }
        images[key] = im
        for (const treat of treatsOf.get(key) || []) buildVariant(key, im, treat)
      })()
      if(embedded)pending.push(done)
      else if (window.MG && typeof MG.delay === 'function') MG.delay(done)
    }
    const img = (key) => (key && images[String(key)]) || null

    /**
     * 真实材质贴图（resources/mg/textures）：用到哪几种就加载哪几种（MG.delay 保证第一帧之前就绪）。
     * 加载不了（文件被删）就退回程序画法，并说一声。
     */
    const texImgs = {}
    const texWanted = new Set()
    for (const shot of sheet.shots) {
      for (const spec of [shot.bg, ...(shot.bg.swap || [])]) {
        const B = BGS[spec.kind]
        if (B && B.tex && TEXTURES[B.tex]) texWanted.add(B.tex)
      }
    }
    for (const key of texWanted) {
      const done = new Promise((resolve) => {
        const im = new Image()
        im.onload = () => {
          texImgs[key] = im
          resolve(null)
        }
        im.onerror = () => {
          warn(`图文片场景：材质贴图「${key}」加载失败，这几镜的底用程序画法兜底`)
          resolve(null)
        }
        im.src = `${TEXTURE_BASE}${TEXTURES[key].file}`
      })
      if(embedded)pending.push(done)
      else if (window.MG && typeof MG.delay === 'function') MG.delay(done)
    }
    const texOf = (key) => (key && texImgs[key]) || null
    // 照片 / 天空「填满」的范围：整镜镜头走过的那一片底（挂载时算一次，画的时候不跳）
    sheet.shots.forEach((shot, i) => {
      const B = BGS[shot.bg.kind]
      if (B && B.cover) shot.__bgExtent = bgExtentOf(shot, sheet.shots[i + 1] || null, W, H, seed)
    })
    /** 调好色的那张（没做 / 不用调就是原图） */
    const imgAs = (key, treat) => {
      const base = img(key)
      if (!base || !treat || treat === 'none') return base
      return variants.get(`${String(key)}|${treat}`) || base
    }

    /**
     * 白色模切边（贴纸）：剪影（alpha ≥ 160 才算物件，软影子不算）沿一圈错开叠画 = 往外扩 px，涂白；再做一张黑的当硬影。
     * 按「素材 + 调色 + 画多大 + 边多宽」缓存，一张贴纸只做一次（最多 49 次 drawImage）。
     */
    const cutCache = new Map()
    function cutOf(cacheKey, src, w, h, px) {
      const key = `${cacheKey}|${Math.round(w)}|${Math.round(h)}|${Math.round(px * 10)}`
      if (cutCache.has(key)) return cutCache.get(key)
      let out = null
      try {
        const iw = Math.max(1, Math.round(w))
        const ih = Math.max(1, Math.round(h))
        const pad = Math.ceil(px + 2)
        const mask = document.createElement('canvas')
        mask.width = iw
        mask.height = ih
        const mx = mask.getContext('2d', { willReadFrequently: true })
        mx.drawImage(src, 0, 0, iw, ih)
        try {
          const d = mx.getImageData(0, 0, iw, ih)
          const a = d.data
          for (let i = 0; i < a.length; i += 4) {
            const on = a[i + 3] >= 160
            a[i] = 255
            a[i + 1] = 255
            a[i + 2] = 255
            a[i + 3] = on ? 255 : 0
          }
          mx.putImageData(d, 0, 0)
        } catch (err) {
          // 读不了像素（跨域加载的）：整张剪影涂白，软影子也会描上一圈，凑合用
          mx.globalCompositeOperation = 'source-in'
          mx.fillStyle = '#ffffff'
          mx.fillRect(0, 0, iw, ih)
          mx.globalCompositeOperation = 'source-over'
        }
        const white = document.createElement('canvas')
        white.width = iw + pad * 2
        white.height = ih + pad * 2
        const wx = white.getContext('2d')
        wx.drawImage(mask, pad, pad)
        const n = clamp(Math.ceil((TAU * px) / 3), 8, 32)
        for (const [r, m] of [[px, n], [px * 0.5, clamp(Math.ceil(n / 2), 6, 16)]]) {
          for (let k = 0; k < m; k += 1) {
            const a = (k / m) * TAU
            wx.drawImage(mask, pad + Math.cos(a) * r, pad + Math.sin(a) * r)
          }
        }
        const black = document.createElement('canvas')
        black.width = white.width
        black.height = white.height
        const bx = black.getContext('2d')
        bx.drawImage(white, 0, 0)
        bx.globalCompositeOperation = 'source-in'
        bx.fillStyle = '#000000'
        bx.fillRect(0, 0, black.width, black.height)
        bx.globalCompositeOperation = 'source-over'
        out = { white, black, pad }
      } catch (err) {
        out = null
      }
      cutCache.set(key, out)
      return out
    }

    /**
     * 小图标（Tabler，kb-mg://lib/icons）：先找实心的，没有就用线条的，都没有画一个小人兜底。
     * 上色 = 画进离屏图再 source-in 涂色，按「名字 + 颜色 + 大小」缓存。
     */
    const iconImgs = {}
    const iconNames = new Set()
    for (const shot of sheet.shots) {
      for (const it of shot.items) {
        if (it.kind === 'icons') {
          for (const c of iconsLayout(it, W, H).cells) iconNames.add(c.name)
        } else if (it.kind === 'checklist') {
          // 第六版：清单行尾的图标、线稿符号里的图标
          for (const r of checklistLayout(it, W, H).rows) {
            if (r.icon) iconNames.add(r.icon)
          }
        } else if (it.kind === 'symbol' && it.symbol === 'icon' && strOf(it.icon)) {
          iconNames.add(strOf(it.icon))
        }
      }
    }
    for (const name of iconNames) {
      if (!/^[a-z0-9-]{1,60}$/.test(name)) {
        warn(`图文片场景：图标名「${name}」不对（Tabler 图标名是小写英文加连字符，比如 user / coin / gas-station），画了一个小人`)
        continue
      }
      const tryLoad = (style) =>
        new Promise((resolve) => {
          const im = new Image()
          im.onload = () => resolve(im)
          im.onerror = () => resolve(null)
          im.src = `kb-mg://lib/icons/icons/${style}/${name}.svg`
        })
      const done = (async () => {
        const im = (await tryLoad('filled')) || (await tryLoad('outline'))
        if (im) iconImgs[name] = im
        else warn(`图文片场景：没有图标「${name}」（mg_reference topic=icons 查名字），画了一个小人`)
      })()
      if(embedded)pending.push(done)
      else if (window.MG && typeof MG.delay === 'function') MG.delay(done)
    }
    const iconCache = new Map()
    function iconOf(name, color, px) {
      const im = iconImgs[name]
      if (!im) return null
      const s = Math.max(4, Math.round(px))
      const key = `${name}|${color}|${s}`
      if (iconCache.has(key)) return iconCache.get(key)
      let c = null
      try {
        c = document.createElement('canvas')
        c.width = s
        c.height = s
        const x = c.getContext('2d')
        x.drawImage(im, 0, 0, s, s)
        x.globalCompositeOperation = 'source-in'
        x.fillStyle = color
        x.fillRect(0, 0, s, s)
        x.globalCompositeOperation = 'source-over'
      } catch (err) {
        c = null
      }
      iconCache.set(key, c)
      return c
    }

    /**
     * 地图（MGKit.geo 的数据 + d3.geoPath → Path2D，画一次存起来）。合规：
     * - 没装 china 数据包：只画海陆轮廓（land），不画国界；中国 / 台湾 / 港澳 / 印度不高亮（它们的国界不是标准画法）；
     * - 装了：国界按标准画法，画到中国的时候带上南海诸岛；
     * - 台湾 / 香港 / 澳门的标注写「中国台湾」「中国香港」「中国澳门」；角上永远标「地图为示意图」（draw 里画）。
     */
    const mapData = new Map()
    const mapItems = []
    for (const shot of sheet.shots) for (const it of shot.items) if (it.kind === 'map') mapItems.push(it)
    if (mapItems.length) {
      const G = window.MGKit && window.MGKit.geo
      if (!G || !window.d3 || typeof Path2D !== 'function') {
        warn('图文片场景：地图元件要先引 d3 / topojson / geo.js（make_reel_scene 会自动带上）—— 这几处只画了一张空的海图卡')
      } else if (window.MG && typeof MG.delay === 'function') {
        MG.delay(buildMaps(G).catch((err) => warn(`图文片场景：地图没画成（${(err && err.message) || err}）`)))
      }
    }
    async function buildMaps(G) {
      const standard = typeof G.has === 'function' && G.has('china')
      const world = await G.world('50m', { standard })
      for (const it of mapItems) {
        try {
          mapData.set(it.__key, buildMap(G, world, it, standard))
        } catch (err) {
          warn(`图文片场景：地图（第 ${Number(it.__key.split(':')[0]) + 1} 镜）没画成：${(err && err.message) || err}`)
        }
      }
    }
    function buildMap(G, world, it, standard) {
      const d3 = window.d3
      const b = mapBox(it, W, H)
      const inset = b.w * 0.025
      const pad = b.w * 0.06
      const list = (v) => (Array.isArray(v) ? v : v === undefined || v === null || v === '' ? [] : [v])
      const find = (name) => {
        const s = strOf(name)
        if (!s) return null
        try {
          return G.country(s)
        } catch (err) {
          return null
        }
      }
      const needsStd = (f) => f && MAP_NEEDS_STANDARD.has(String(f.id)) && !(f.properties && (f.properties.standard || f.properties.clipped))
      const place = (v) => {
        if (Array.isArray(v) && v.length >= 2 && Number.isFinite(Number(v[0])) && Number.isFinite(Number(v[1]))) return [Number(v[0]), Number(v[1])]
        const f = find(v)
        if (!f) {
          if (strOf(v)) warn(`图文片场景：地图里找不到「${strOf(v)}」（国家写中文名 / 英文名 / 两位代码，具体地点写 [经度, 纬度]）`)
          return null
        }
        return G.labelPoint(f)
      }
      const hl = []
      for (const name of list(it.highlight)) {
        const f = find(name)
        if (!f) {
          warn(`图文片场景：地图里找不到「${strOf(name)}」，没高亮`)
          continue
        }
        if (!standard && needsStd(f)) {
          warn(`图文片场景：没装 china 数据包，「${strOf(name)}」的国界不是中国标准画法，没高亮（征得用户同意后用 mg_data 装 china 数据包）`)
          continue
        }
        hl.push({ f, name: strOf(name) })
      }
      const times = mapTimes(it)
      const routes = (Array.isArray(it.routes) ? it.routes : it.route ? [it.route] : []).map((r, i) => {
        const pathIn = Array.isArray(r) ? r : r && Array.isArray(r.path) ? r.path : []
        const spec = r && !Array.isArray(r) && typeof r === 'object' ? r : {}
        return { pts: pathIn.map(place).filter(Boolean), color: strOf(spec.color), dash: spec.dash === true, at: times.routes[i].at, sec: times.routes[i].sec }
      })
      const pins = (Array.isArray(it.pins) ? it.pins : []).map((p, i) => {
        const spec = p && typeof p === 'object' && !Array.isArray(p) ? p : { at: p }
        const at = place(spec.at)
        return at ? { ll: at, label: strOf(spec.label) || (typeof p === 'string' ? p : ''), at: times.pins[i] } : null
      })
      // 取景：fit 给的；不给按高亮 + 航线 + 地点钉；都没有（或 fit:"world"）就整个世界
      const geo = []
      const pt = (ll) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: ll } })
      if (it.fit !== 'world') {
        for (const name of list(it.fit)) {
          const f = find(name)
          if (f) geo.push(f)
          else if (Array.isArray(name)) geo.push(pt(place(name) || [0, 0]))
        }
        if (!geo.length) {
          for (const h of hl) geo.push(h.f)
          for (const r of routes) for (const ll of r.pts) geo.push(pt(ll))
          for (const p of pins) if (p) geo.push(pt(p.ll))
        }
      }
      const showsChina = standard && [...hl.map((h) => h.f), ...geo].some((f) => f && (String(f.id) === '156' || (f.properties && f.properties.adcode)))
      if (showsChina && world.southSea && it.fit !== 'world') geo.push(world.southSea)
      const ext = [[inset + pad, inset + pad], [b.w - inset - pad, b.h - inset - pad]]
      const worldView = !geo.length
      const proj = worldView ? d3.geoNaturalEarth1() : d3.geoMercator()
      if (worldView) proj.fitExtent(ext, { type: 'Sphere' })
      else {
        proj.fitExtent(ext, { type: 'FeatureCollection', features: geo })
        // 只有一个点（一个地点钉）时会放到无穷大：最多放到「一张卡宽 ≈ 15 个经度」，以它为中心
        const maxScale = b.w / (15 * (Math.PI / 180))
        if (!(proj.scale() <= maxScale)) {
          proj.scale(maxScale).center(d3.geoCentroid({ type: 'FeatureCollection', features: geo })).translate([b.w / 2, b.h / 2])
        }
      }
      const path = d3.geoPath(proj)
      const P2 = (g) => {
        const s = g ? path(g) : null
        return s ? new Path2D(s) : null
      }
      const xy = (ll) => {
        const p = proj(ll)
        return p && Number.isFinite(p[0]) && Number.isFinite(p[1]) ? p : null
      }
      const labelOf = (h) => {
        const s = h.name
        if (/台湾|Taiwan|^TW$/i.test(s)) return '中国台湾'
        if (/香港|Hong ?Kong|^HK$/i.test(s)) return '中国香港'
        if (/澳门|Macao|Macau|^MO$/i.test(s)) return '中国澳门'
        return /[\u4e00-\u9fff]/.test(s) ? s : (h.f.properties && (h.f.properties.zh || h.f.properties.name)) || s
      }
      const showSouthSea = showsChina && world.southSea ? (() => {
        const bb = path.bounds(world.southSea)
        return bb[1][0] > 0 && bb[0][0] < b.w && bb[1][1] > 0 && bb[0][1] < b.h
      })() : false
      const pinsOut = pins.filter(Boolean).map((p) => {
        const q = xy(p.ll)
        return q ? { x: q[0], y: q[1], label: p.label, at: p.at } : null
      }).filter(Boolean)
      // 国名标注离一个带字的地点钉太近就不标（实测「沙特阿拉伯」压在「沙特」钉的牌子上）
      const labelsOut = (it.labels === false ? [] : hl.map((h) => {
        const q = xy(G.labelPoint(h.f))
        return q ? { x: q[0], y: q[1], text: labelOf(h), at: times.hlAt + 0.15 } : null
      }).filter(Boolean)).filter((l) => !pinsOut.some((p) => p.label && Math.hypot(p.x - l.x, p.y - l.y) < b.w * 0.12))
      return {
        standard,
        land: P2(world.land),
        // 国界只在标准画法下画（没装 china 数据包时只画海陆轮廓）
        borders: standard ? P2({ type: 'FeatureCollection', features: world.countries }) : null,
        hl: hl.map((h) => ({ path: P2(h.f), color: strOf(it.color) })).filter((h) => h.path),
        southSea: showSouthSea ? P2(world.southSea) : null,
        routes: routes
          .filter((r) => r.pts.length >= 2)
          .map((r) => {
            const pts = []
            for (let k = 1; k < r.pts.length; k += 1) {
              const f = d3.geoInterpolate(r.pts[k - 1], r.pts[k])
              const dist = d3.geoDistance(r.pts[k - 1], r.pts[k])
              const n = clamp(Math.round(dist * 60), 6, 80)
              for (let j = k === 1 ? 0 : 1; j <= n; j += 1) {
                const p = xy(f(j / n))
                if (p) pts.push(p)
              }
            }
            return { pts, color: r.color, dash: r.dash, at: r.at, sec: r.sec }
          }),
        pins: pinsOut,
        labels: labelsOut,
        hlAt: times.hlAt
      }
    }
    /**
     * 第七版：抠像主体的几样派生图（轮廓光的单色剪影、边缘融进底的渐隐、倒影、沿轮廓的距离场），
     * 图片按「素材 + 调色 + 画多大」缓存一次；视频每帧做（按 currentTime 缓存，同一帧画两次不重算）。
     */
    const fxCache = new Map()
    const isVideo = (src) => !!src && typeof src.videoWidth === 'number' && typeof src.currentTime === 'number'
    const cacheGet = (key, src, make) => {
      const k = isVideo(src) ? `${key}@${src.currentTime.toFixed(3)}` : key
      if (fxCache.has(k)) return fxCache.get(k)
      let out = null
      try {
        out = make()
      } catch (err) {
        out = null
      }
      // 视频的每帧结果只留最近一张（同一个 key 前缀的旧帧丢掉）
      if (isVideo(src)) for (const old of [...fxCache.keys()]) if (old.startsWith(`${key}@`)) fxCache.delete(old)
      fxCache.set(k, out)
      if (fxCache.size > 400) fxCache.delete(fxCache.keys().next().value)
      return out
    }
    const canvasOf = (w, h) => {
      const c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(w))
      c.height = Math.max(1, Math.round(h))
      return c
    }
    /** 视频贴纸逐帧调色 / 抠像（图片的在挂载时做好了，见 buildVariant）：画到贴纸大小（长边最多 960）再处理 */
    function liveOf(cacheKey, src, w, h, mode) {
      return cacheGet(`live|${cacheKey}|${mode}|${Math.round(w)}x${Math.round(h)}`, src, () => {
        const k = Math.min(1, 960 / Math.max(w, h, 1))
        const c = canvasOf(w * k, h * k)
        const x = c.getContext('2d', { willReadFrequently: true })
        x.drawImage(src, 0, 0, c.width, c.height)
        const data = x.getImageData(0, 0, c.width, c.height)
        gradePixels(data.data, c.width, c.height, mode, look, seed)
        x.putImageData(data, 0, 0)
        return c
      })
    }
    /** 单色剪影（轮廓光、电弧描边用）：source-in 涂色，不读像素 */
    function tintOf(cacheKey, src, w, h, color) {
      return cacheGet(`tint|${cacheKey}|${color}|${Math.round(w)}x${Math.round(h)}`, src, () => {
        const c = canvasOf(w, h)
        const x = c.getContext('2d')
        x.drawImage(src, 0, 0, c.width, c.height)
        x.globalCompositeOperation = 'source-in'
        x.fillStyle = color
        x.fillRect(0, 0, c.width, c.height)
        return c
      })
    }
    /** 边缘融进底：四边各自一段线性渐隐（bottom / top / left / right 是那一边渐隐的宽度，占物件高 / 宽的比例） */
    function fadedOf(cacheKey, src, w, h, f) {
      return cacheGet(`fade|${cacheKey}|${JSON.stringify(f)}|${Math.round(w)}x${Math.round(h)}`, src, () => {
        const c = canvasOf(w, h)
        const x = c.getContext('2d')
        x.drawImage(src, 0, 0, c.width, c.height)
        x.globalCompositeOperation = 'destination-in'
        const side = (x0, y0, x1, y1, len) => {
          if (!(len > 0)) return
          const g = x.createLinearGradient(x0, y0, x1, y1)
          g.addColorStop(0, 'rgba(0,0,0,0)')
          g.addColorStop(clamp01(len), 'rgba(0,0,0,1)')
          g.addColorStop(1, 'rgba(0,0,0,1)')
          x.fillStyle = g
          x.fillRect(0, 0, c.width, c.height)
        }
        side(0, c.height, 0, 0, f.bottom)
        side(0, 0, 0, c.height, f.top)
        side(0, 0, c.width, 0, f.left)
        side(c.width, 0, 0, 0, f.right)
        return c
      })
    }
    /** 倒影：上下翻过来、贴着物件底边往下渐隐（湿地面那种） */
    function mirrorOf(cacheKey, src, w, h, alpha, fade) {
      return cacheGet(`mirror|${cacheKey}|${alpha}|${fade}|${Math.round(w)}x${Math.round(h)}`, src, () => {
        const c = canvasOf(w, h)
        const x = c.getContext('2d')
        x.translate(0, c.height)
        x.scale(1, -1)
        x.drawImage(src, 0, 0, c.width, c.height)
        x.setTransform(1, 0, 0, 1, 0, 0)
        x.globalCompositeOperation = 'destination-in'
        const g = x.createLinearGradient(0, 0, 0, c.height * clamp(fade, 0.05, 1))
        g.addColorStop(0, `rgba(0,0,0,${clamp01(alpha)})`)
        g.addColorStop(1, 'rgba(0,0,0,0)')
        x.fillStyle = g
        x.fillRect(0, 0, c.width, c.height)
        return c
      })
    }
    /**
     * 沿轮廓往外的距离场（同心环底用）：把物件的透明度按格子采样（格子 cell px），两遍倒角距离变换，
     * 覆盖物件四周 rx × ry（一般铺满整个画面）。物件里面是 0，往外每格加 1 / √2。
     */
    function fieldOf(cacheKey, src, w, h, cell, rx, ry) {
      // 视频也只按第一次画到的那一帧算一次（距离场逐帧重算太重；人在原地说话时轮廓差不多）
      return cacheGet(`field|${cacheKey}|${Math.round(w)}x${Math.round(h)}|${cell.toFixed(2)}|${Math.round(rx)}|${Math.round(ry)}`, null, () => {
        const gw = Math.max(8, Math.ceil((rx * 2) / cell))
        const gh = Math.max(8, Math.ceil((ry * 2) / cell))
        const mw = Math.max(2, Math.round(w / cell))
        const mh = Math.max(2, Math.round(h / cell))
        const m = canvasOf(mw, mh)
        const mx = m.getContext('2d', { willReadFrequently: true })
        mx.drawImage(src, 0, 0, mw, mh)
        const a = mx.getImageData(0, 0, mw, mh).data
        const D = new Float32Array(gw * gh)
        const BIG = 1e6
        const ox = Math.round((gw - mw) / 2)
        const oy = Math.round((gh - mh) / 2)
        for (let j = 0; j < gh; j += 1) {
          for (let i = 0; i < gw; i += 1) {
            const u = i - ox
            const v = j - oy
            const inside = u >= 0 && v >= 0 && u < mw && v < mh && a[(v * mw + u) * 4 + 3] > 110
            D[j * gw + i] = inside ? 0 : BIG
          }
        }
        const R2 = Math.SQRT2
        for (let j = 0; j < gh; j += 1) {
          for (let i = 0; i < gw; i += 1) {
            const o = j * gw + i
            let v = D[o]
            if (i > 0) v = Math.min(v, D[o - 1] + 1)
            if (j > 0) {
              v = Math.min(v, D[o - gw] + 1)
              if (i > 0) v = Math.min(v, D[o - gw - 1] + R2)
              if (i < gw - 1) v = Math.min(v, D[o - gw + 1] + R2)
            }
            D[o] = v
          }
        }
        for (let j = gh - 1; j >= 0; j -= 1) {
          for (let i = gw - 1; i >= 0; i -= 1) {
            const o = j * gw + i
            let v = D[o]
            if (i < gw - 1) v = Math.min(v, D[o + 1] + 1)
            if (j < gh - 1) {
              v = Math.min(v, D[o + gw] + 1)
              if (i < gw - 1) v = Math.min(v, D[o + gw + 1] + R2)
              if (i > 0) v = Math.min(v, D[o + gw - 1] + R2)
            }
            D[o] = v
          }
        }
        return { D, gw, gh, cell, x0: -gw * cell / 2, y0: -gh * cell / 2, img: canvasOf(gw, gh) }
      })
    }
    /** 给元件 draw 用的小工具（模切边、图标、地图）：都是挂载时做好 / 缓存的 */
    const kit = {
      cut: cutOf,
      icon: iconOf,
      map: (key) => mapData.get(key) || null,
      // 第七版
      live: liveOf,
      tint: tintOf,
      faded: fadedOf,
      mirror: mirrorOf,
      field: fieldOf,
      scratch: (name, w, h) => bufSized(`kit:${name}`, w, h),
      isVideo,
      animFps: () => animFps
    }

    const cv = document.createElement('canvas')
    cv.width = W
    cv.height = H
    cv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;display:block'
    if(!embedded)document.body.appendChild(cv)
    /** 画在哪：平时是画面本身；撕纸过渡要先把上一镜的最后一张画进缓冲，那时临时换成缓冲的 ctx（见 tearOver） */
    let ctx = cv.getContext('2d')

    // 颗粒只做一次（时间无关的质感）
    let grainTex = null
    const grainAmount = P.grain === undefined ? look.grain : Number(P.grain) || 0
    function grain() {
      if (grainTex || grainAmount <= 0.004) return grainTex
      const s = 256
      const c = document.createElement('canvas')
      c.width = s
      c.height = s
      const x = c.getContext('2d')
      const im = x.createImageData(s, s)
      for (let i = 0; i < im.data.length; i += 4) {
        const v = 128 + (rnd(seed, i, 7) - 0.5) * 255
        im.data[i] = im.data[i + 1] = im.data[i + 2] = v
        im.data[i + 3] = 255
      }
      x.putImageData(im, 0, 0)
      grainTex = c
      return c
    }

    const shotAt = (t) => {
      for (const s of sheet.shots) if (t >= s.t && t < s.end) return s
      return sheet.shots[sheet.shots.length - 1] || null
    }

    /**
     * 一层在这一刻的变换（镜头 × 这一层的视差倍率）：
     *   屏幕 = (中心 + x, y) + R(r)·s·(p − 中心 − (lx, ly))
     * 聚焦跟拍用「看向哪」（lx / ly），老的匀速小运动用屏幕偏移（x / y），推镜穿越在上面再乘一层缩放。
     */
    function layerTf(shot, ltq, rate, next) {
      // 跟拍：老口径的视差打折用（见 FOCUS.depthPan）；大画布按组的远近给足（见 BOARD）
      return layerTfOf(shot, ltq, rate, next, W, H, seed, unit)
    }

    /**
     * 镜头从这一张到下一张画面走了多少（中景层）：画面中心那个点在屏幕上挪了多远、整体放大了多少。
     * 给运动模糊用 —— 教程里成片都开着运动模糊（快门 80–180°），一拍二的跳动才不显得卡。
     */
    function motionOf(a, b) {
      const ar = ((a.r || 0) * Math.PI) / 180
      const br = ((b.r || 0) * Math.PI) / 180
      // a 下落在屏幕中心的那个点（层坐标）
      const vx = -a.x / a.s
      const vy = -a.y / a.s
      const px = W / 2 + a.lx + vx * Math.cos(-ar) - vy * Math.sin(-ar)
      const py = H / 2 + a.ly + vx * Math.sin(-ar) + vy * Math.cos(-ar)
      // 它在 b 下落到哪
      const qx = px - W / 2 - b.lx
      const qy = py - H / 2 - b.ly
      const sx = W / 2 + b.x + b.s * (qx * Math.cos(br) - qy * Math.sin(br))
      const sy = H / 2 + b.y + b.s * (qx * Math.sin(br) + qy * Math.cos(br))
      return { dx: sx - W / 2, dy: sy - H / 2, ds: b.s / Math.max(0.01, a.s) - 1 }
    }

    /**
     * 镜头看得到的那一片底落在哪几块上（程序画的底：按画面大小画一块、外面镜像拼）。
     * 返回块号范围（0 = 底本身，±1、±2… = 镜像拼过去的那几块）：大画布摇得远，最多 ±4。
     */
    function bgTiles(tr, wx, wy) {
      const a = bgAreaOf(tr, W, H, wx, wy)
      // 半个像素的余量：浮点误差不该多补一整块
      return {
        i0: clamp(Math.floor((a.x0 + 0.5) / W), -4, 4),
        i1: clamp(Math.floor((a.x1 - 0.5) / W), -4, 4),
        j0: clamp(Math.floor((a.y0 + 0.5) / H), -4, 4),
        j1: clamp(Math.floor((a.y1 - 0.5) / H), -4, 4),
        area: a
      }
    }

    /**
     * 甩镜在这一刻把画面推开多远（层倍率 1 的量）和这一张画面期间走了多远（算拖影用）。
     * 进：expo 减速收回 0；出：下一镜要甩进来时，这一镜最后 0.3 秒按 ease-in 加速甩走，方向跟下一镜一致。
     */
    function whipOf(shot, ltq, next) {
      let off = 0
      let vel = 0
      let u = DIRS[shot.whipDir] || DIRS.up
      const step = 1 / animFps
      if (shot.trans === 'whip' && ltq < shot.whipSec) {
        /**
         * 三次方减速，不用 expo：expo 三成时间就走完九成路，出图一看 0.3 秒就落位了；
         * 参考片里镜头穿过天空要走二十来帧，草地和标题是在后半程慢慢落下来的。
         */
        const f = (q) => (1 - E.out(clamp01(q))) * WHIP_IN
        off = f(ltq / shot.whipSec)
        vel = Math.abs(f((ltq + step) / shot.whipSec) - off)
      }
      if (next && next.trans === 'whip') {
        const outSec = Math.min(WHIP_OUT_SEC, shot.d * 0.5)
        const r = shot.d - ltq
        if (r < outSec) {
          const g = (q) => -E.in(clamp01(q)) * WHIP_OUT
          const q = 1 - r / outSec
          const o = g(q)
          vel = Math.max(vel, Math.abs(g(q + step / outSec) - o))
          off += o
          u = DIRS[next.whipDir] || DIRS.up
        }
      }
      return { off, vel, u }
    }

    /**
     * 甩镜拖影：整帧沿运动方向叠 8 张取平均，偏移从 -½ 到 +½ 对称铺开（拖影不偏向一边）。
     * ctx.filter 的 blur 是各向同性的高斯，糊成一团，出不来参考片里那种纵向的拉丝。
     *
     * 走 blurPass：底下垫一张不动的整帧，第 i 张按 1/(i+2) 叠上去。
     * 以前是先 clearRect 清空、再按 1/(i+1) 叠 —— 往一边挪开的那几张盖不到另一边的边缘，
     * 那一条只剩一半张数叠出来的半透明，透出页面的白底：横甩的转场画面左（右）边一条一条台阶状的白边
     * （用户截图：红底卡片转场时左侧发白）。垫了整帧之后边上盖不到的地方就是它本身，不会透底。
     */
    let smearBuf = null
    function smear(u, lenPx) {
      if (lenPx < 1.5) return
      blurPass(8, u.x * lenPx, u.y * lenPx, 0)
    }

    /**
     * 镜头运动模糊：和 smear 同一个 running average，只是每一张除了平移还绕画面中心缩放 ——
     * 推近时是放射状的糊，摇镜时是沿方向的糊，两种同时有就一起。
     * 先垫一张不动的整帧：挪开 / 缩小的那几张边上盖不到的地方就是它，不会糊出一条半透明的边。
     *
     * 张数跟着糊的长度走：以前固定 8 张，峰速那一帧一张和一张隔开十来个像素，大字成了一道道重影
     * （看着像描边糊成一片、笔画连在一起）。现在分两遍叠：第一遍 8–16 张铺满整段，第二遍在第一遍的结果上
     * 再叠几张、铺满一个间隔 —— 等于几十张、相邻不到 2 像素（两个方框卷起来是梯形，边上更柔），一帧只画二十来次。
     * 一遍铺 24 张、隔 3 像素时，快的那几帧字的横笔画还看得出一道道细纹（全分辨率放大看的）。
     * 糊的长度封顶长边的 5%（再长字就认不出了；也给最坏情况的开销封了顶）。
     */
    function camBlur(dx, dy, ds, dr) {
      // 这一张画面期间走得最远的那个像素：平移 + 画面角上那一点被缩放 / 旋转带出的位移
      let r = dr || 0
      const reach = Math.hypot(dx, dy) + (Math.abs(ds) * Math.hypot(W, H)) / 2 + (Math.abs(r) * Math.hypot(W, H)) / 2
      const cap = Math.max(W, H) * CAM_BLUR_MAX
      if (reach > cap) {
        const k = cap / reach
        dx *= k
        dy *= k
        ds *= k
        r *= k
      }
      const n = clamp(Math.ceil(Math.min(reach, cap) / 8) + 1, 8, 16)
      const gap = Math.min(reach, cap) / (n - 1)
      const m = gap > 2 ? clamp(Math.ceil(gap / 2), 2, 6) : 1
      blurPass(n, dx, dy, ds, r)
      // 第二遍：m 张各隔 gap/m，正好填满第一遍的一个间隔（和相邻那张的第二遍首尾不重叠）
      if (m > 1) {
        const f = (m - 1) / m / (n - 1)
        blurPass(m, dx * f, dy * f, ds * f, r * f)
      }
    }

    /** 一遍运动模糊：整帧拷进缓冲，沿运动方向（平移 dx / dy、绕中心缩放 ds、绕中心转 dr 弧度）叠 n 张取平均 */
    function blurPass(n, dx, dy, ds, dr) {
      if (!smearBuf) {
        smearBuf = document.createElement('canvas')
        smearBuf.width = W
        smearBuf.height = H
      }
      const s = smearBuf.getContext('2d')
      s.setTransform(1, 0, 0, 1, 0, 0)
      s.globalAlpha = 1
      s.globalCompositeOperation = 'source-over'
      s.clearRect(0, 0, W, H)
      s.drawImage(cv, 0, 0)
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      for (let i = 0; i < n; i += 1) {
        const f = i / (n - 1) - 0.5
        const k = 1 + ds * f
        // 底下那张不动的整帧算第 0 张，第 i 张按 1/(i+2) 叠上去：叠完每张权重一样
        ctx.globalAlpha = 1 / (i + 2)
        if (dr) {
          const m = matMap(W / 2, H / 2, W / 2 + dx * f, H / 2 + dy * f, k, (dr * f * 180) / Math.PI)
          ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5])
        } else ctx.setTransform(k, 0, 0, k, (W / 2) * (1 - k) + dx * f, (H / 2) * (1 - k) + dy * f)
        ctx.drawImage(smearBuf, 0, 0)
      }
      ctx.restore()
    }

    const safe = sheet.safe || safeOf(null)

    /**
     * 屏幕上再兜一次：镜头推近、grow 放大、视差会把元件推出画面 / 推进字幕带 —— 按它这会儿在屏幕上的外框拉回来：
     * - 字类宽过画面 94% 就等比缩、左右出了边就往里挪（「加油站排长队」那一镜，镜头冲着油桶推近，没在跟的大字被放大出了血）；
     * - 有安全区时，所有画面内容的下沿不进字幕带、上沿不出顶，装不下就缩。
     * 按入场进度、按它在不在画面里渐进地加：飞入的过程不被拽着走，摆在画外等镜头摇过去的也不会被提前拉进来。
     *
     * 两种「在不在画面里」分开算：
     * - 字幕带（下沿）：中心在画面里就整个拉上来，出了画面 0.3 个画面以上才放手；
     * - 左右出边、上沿出顶、字宽过画面：中心离边 12% 以上才整个拉，中心快到边上就放手 —— 它是在**出画**
     *   （镜头推 / 摇向别处），拽住只会留半截字挂在画面边上（实测：镜头冲着下面的美元推近，上面的大字被拽回来一半）。
     *   落稳那一刻整个在 / 整个出去，由 focusPlan 的 wholeText 排好。
     */
    function guardItem(raw, ip, imgFor) {
      if (!GUARD_KINDS.has(raw.kind) || DECOR_LAYERS.has(raw.layer) || raw.safe === false) return
      if (!(ip > 0.001)) return
      if (typeof ctx.getTransform !== 'function' || typeof DOMMatrix !== 'function') return
      const text = TEXT_KINDS.has(raw.kind)
      if (!text && !safe.on) return
      const box = itemBox(raw, W, H, raw.kind === 'sticker' ? imgFor(raw.asset) : null)
      const m = ctx.getTransform()
      let x0 = Infinity
      let x1 = -Infinity
      let y0 = Infinity
      let y1 = -Infinity
      for (const [px, py] of [
        [box.x - box.w / 2, box.y - box.h / 2],
        [box.x + box.w / 2, box.y - box.h / 2],
        [box.x - box.w / 2, box.y + box.h / 2],
        [box.x + box.w / 2, box.y + box.h / 2]
      ]) {
        const sx = m.a * px + m.c * py + m.e
        const sy = m.b * px + m.d * py + m.f
        x0 = Math.min(x0, sx)
        x1 = Math.max(x1, sx)
        y0 = Math.min(y0, sy)
        y1 = Math.max(y1, sy)
      }
      // 字幕带：中心在画面里 = 1，出了画面 0.3 个画面以上 = 0（画外摆放的元件等镜头摇过去再管）；
      // 左右 / 上沿 / 字宽：中心离边 12% 以上 = 1，中心到了边上 = 0（在出画，不拽）—— 口径在 guardMath（排版检查也用它）
      const g = guardMath({ x0, x1, y0, y1 }, W, H, safe, text, ip)
      if (Math.abs(g.fk - 1) < 1e-6 && !g.tx && !g.ty) return
      ctx.setTransform(new DOMMatrix().translate(g.cx + g.tx, g.cy + g.ty).scale(g.fk, g.fk).translate(-g.cx, -g.cy).multiply(m))
    }

    // ── 第五版：画元件用的小工具（支点、露出的范围、滤镜、碎片聚合、物件自己的动画、缓冲、快速虚化）────

    const SHORT = Math.min(W, H)
    /** 元件的支点（层坐标）：c 中心 / top 上沿 / bottom 下沿 / fan 扇形的轴（下沿往上一点，扑克牌捏着的地方） */
    const pivotPt = (bb, pivot) =>
      pivot === 'top'
        ? { x: bb.x, y: bb.y - bb.h / 2 }
        : pivot === 'bottom'
          ? { x: bb.x, y: bb.y + bb.h / 2 }
          : pivot === 'fan'
            ? { x: bb.x, y: bb.y + bb.h * 0.42 }
            : { x: bb.x, y: bb.y }

    /** 入场露出的范围（擦出 / 圆形展开 / 冒出），在层坐标里裁 */
    function clipEnter(c, bb) {
      const pad = Math.max(bb.w, bb.h) * 0.12
      const x0 = bb.x - bb.w / 2 - pad
      const y0 = bb.y - bb.h / 2 - pad
      const w = bb.w + pad * 2
      const h = bb.h + pad * 2
      ctx.beginPath()
      if (c.kind === 'wipe') {
        const k = Math.max(0.0001, c.k)
        if (c.from === 'right') ctx.rect(x0 + w * (1 - k), y0, w * k, h)
        else if (c.from === 'top') ctx.rect(x0, y0, w, h * k)
        else if (c.from === 'bottom') ctx.rect(x0, y0 + h * (1 - k), w, h * k)
        else ctx.rect(x0, y0, w * k, h)
      } else if (c.kind === 'iris') ctx.arc(bb.x, bb.y, Math.max(0.5, c.k * Math.hypot(bb.w, bb.h) * 0.6), 0, TAU)
      else {
        // 冒出：地平线 = 元件的下沿，线以上都露
        const big = Math.max(W, H) * 4
        ctx.rect(bb.x - big, bb.y + bb.h / 2 + SHORT * 0.004 - big, big * 2, big)
      }
      ctx.clip()
    }

    /** 元件的滤镜：虚（px）、亮度、饱和度、红青色散 */
    function filterOf(blurPx, bright, sat, chroma) {
      const parts = []
      if (blurPx > 0.35) parts.push(`blur(${blurPx.toFixed(2)}px)`)
      if (bright !== undefined && Math.abs(bright - 1) > 0.01) parts.push(`brightness(${bright.toFixed(3)})`)
      if (sat !== undefined && Math.abs(sat - 1) > 0.01) parts.push(`saturate(${sat.toFixed(3)})`)
      if (chroma > 0.02) {
        const d = (SHORT * 0.008 * chroma).toFixed(1)
        const a = (0.7 * chroma).toFixed(2)
        parts.push(`drop-shadow(${d}px 0 0 rgba(255,0,70,${a})) drop-shadow(-${d}px 0 0 rgba(0,230,255,${a}))`)
      }
      return parts.length ? parts.join(' ') : 'none'
    }

    /** 碎片聚合入场：元件切成 4×4 块，从四面八方飞回来拼上 */
    function drawTiles(env, bb, k, base, sd, salt) {
      const n = 4
      const pad = Math.max(bb.w, bb.h) * 0.06
      const x0 = bb.x - bb.w / 2 - pad
      const y0 = bb.y - bb.h / 2 - pad
      const tw = (bb.w + pad * 2) / n
      const th = (bb.h + pad * 2) / n
      for (let i = 0; i < n * n; i += 1) {
        const ci = i % n
        const cj = Math.floor(i / n)
        const d = rnd(sd, salt * 97 + i, 75) * 0.4
        const u = E.out(clamp01((k - d) / 0.6))
        if (u <= 0) continue
        const a = TAU * rnd(sd, salt * 97 + i, 76)
        const dist = (1 - u) * SHORT * (0.35 + 0.3 * rnd(sd, salt * 97 + i, 77))
        const tx = x0 + (ci + 0.5) * tw
        const ty = y0 + (cj + 0.5) * th
        ctx.save()
        ctx.globalAlpha *= clamp01(u * 3)
        ctx.translate(tx + Math.cos(a) * dist, ty + Math.sin(a) * dist)
        ctx.rotate((1 - u) * rsym(sd, salt * 97 + i, 78) * Math.PI)
        ctx.translate(-tx, -ty)
        ctx.beginPath()
        ctx.rect(x0 + ci * tw - 0.5, y0 + cj * th - 0.5, tw + 1, th + 1)
        ctx.clip()
        ctx.filter = base
        COMPS[env.it.kind].draw(Object.assign({}, env, { ctx }))
        ctx.restore()
      }
    }

    /** 画一个元件（带它自己的动画：复制出来的几张、本体的变换、加的那一层） */
    function drawWithAnim(env, bb, an, base, blurPx, en) {
      const comp = COMPS[env.it.kind]
      const one = (tf) => {
        ctx.save()
        if (tf) {
          const P = pivotPt(bb, tf.pivot)
          ctx.translate(P.x + (tf.dx || 0), P.y + (tf.dy || 0))
          if (tf.rot) ctx.rotate((tf.rot * Math.PI) / 180)
          const s = tf.s === undefined ? 1 : tf.s
          ctx.scale(s * (tf.sx === undefined ? 1 : tf.sx) * (tf.mirror ? -1 : 1), s * (tf.sy === undefined ? 1 : tf.sy))
          ctx.translate(-P.x, -P.y)
          if (tf.a !== undefined) ctx.globalAlpha *= clamp01(tf.a)
        }
        ctx.filter = tf && tf.bright !== undefined && Math.abs(tf.bright - 1) > 0.01 ? filterOf(blurPx, (en.bright || 1) * tf.bright, en.sat, en.chroma) : base
        const blend = BLENDS[env.it.blend]
        if (blend) ctx.globalCompositeOperation = blend
        if (needsPost(env.it)) postDraw(env, bb)
        else comp.draw(Object.assign({}, env, { ctx }))
        ctx.restore()
      }
      if (!an) {
        one(null)
        return
      }
      if (an.fx && (an.fx.kind === 'glow' || an.fx.kind === 'ring')) drawFx(an.fx, bb, env)
      for (const c of an.behind) one(c)
      one(an.base)
      for (const c of an.front) one(c)
      if (an.fx && (an.fx.kind === 'sparkle' || an.fx.kind === 'shine')) drawFx(an.fx, bb, env)
    }

    /**
     * 第七版：要先画进一张缓冲、处理完再贴回来的元件 ——
     * tilt 3D 透视（后仰 / 侧转）、quad 四角钉进照片里的一块屏幕、fill 字里透出画面、echo 身后一个放大的虚影、
     * enter:"write" 签名一样从左往右写出来（软边）、anim:"wave" 旗子 / 纸飘（竖条按正弦错开）。
     * 缓冲按元件外框（层坐标）开、按镜头这会儿的缩放取分辨率，贴回来时还是同一个变换 —— 和直接画一模一样，只多了处理。
     */
    function needsPost(it) {
      return !!(it.tilt || Array.isArray(it.quad) || it.fill || it.echo || (it.enter === 'write' && it.__wipeP < 1) || (it.anim === 'wave' && it.__waveT >= 0))
    }
    function postDraw(env, bb) {
      const it = env.it
      const comp = COMPS[it.kind]
      const m = typeof ctx.getTransform === 'function' ? ctx.getTransform() : { a: 1, b: 0 }
      let sc = clamp(Math.hypot(m.a, m.b), 0.3, 2.5)
      const pad = Math.max(bb.w, bb.h) * (it.anim === 'wave' ? 0.2 : 0.06) + SHORT * 0.02
      const x0 = bb.x - bb.w / 2 - pad
      const y0 = bb.y - bb.h / 2 - pad
      const bw = bb.w + pad * 2
      const bh = bb.h + pad * 2
      const cap = 2600
      if (Math.max(bw, bh) * sc > cap) sc = cap / Math.max(bw, bh)
      const buf = bufSized('post', bw * sc, bh * sc)
      const bx = buf.getContext('2d')
      bx.setTransform(1, 0, 0, 1, 0, 0)
      bx.globalAlpha = 1
      bx.globalCompositeOperation = 'source-over'
      bx.filter = 'none'
      bx.clearRect(0, 0, buf.width, buf.height)
      bx.setTransform(sc, 0, 0, sc, -x0 * sc, -y0 * sc)
      comp.draw(Object.assign({}, env, { ctx: bx }))
      bx.setTransform(1, 0, 0, 1, 0, 0)
      let src = buf
      // 字里透出画面：ghost = 深色半透明（正片叠底，火光在字里变暗还是火光）；{ asset } / "bg" = 字里就是那张图 / 那段视频
      let ghost = null
      if (it.fill === 'ghost' || it.fill === 'glass') {
        bx.globalCompositeOperation = 'source-in'
        bx.fillStyle = it.fillColor || (it.fill === 'glass' ? '#ffffff' : '#141414')
        bx.fillRect(0, 0, buf.width, buf.height)
        bx.globalCompositeOperation = 'source-over'
        ghost = { alpha: Number(it.fillAlpha) > 0 ? clamp(Number(it.fillAlpha), 0.05, 1) : it.fill === 'glass' ? 0.5 : 0.62, op: it.fill === 'glass' ? 'screen' : 'multiply' }
      } else if (it.__fillKey) {
        const fim = env.img(it.__fillKey)
        if (fim) {
          const fb = bufSized('postFill', buf.width, buf.height)
          const fx = fb.getContext('2d')
          fx.setTransform(1, 0, 0, 1, 0, 0)
          fx.globalCompositeOperation = 'source-over'
          fx.globalAlpha = 1
          fx.clearRect(0, 0, fb.width, fb.height)
          const R = coverRect(fim, { x: (bb.x - bb.w / 2 - x0) * sc, y: (bb.y - bb.h / 2 - y0) * sc, w: bb.w * sc, h: bb.h * sc })
          fx.drawImage(fim, R.x, R.y, R.w, R.h)
          if (Number(it.fillDim) > 0) {
            fx.fillStyle = rgba('#000000', clamp01(Number(it.fillDim)))
            fx.fillRect(0, 0, fb.width, fb.height)
          }
          fx.globalCompositeOperation = 'destination-in'
          fx.drawImage(buf, 0, 0)
          fx.globalCompositeOperation = 'source-over'
          src = fb
        }
      }
      // 签名写出来：一道带软边的竖线从左往右扫，扫过的露出来
      if (it.enter === 'write' && it.__wipeP < 1) {
        const p = clamp01(it.__wipeP)
        const fe = Math.max(4, bb.w * sc * 0.06)
        const left = (bb.x - bb.w / 2 - x0) * sc
        const edge = left + (bb.w * sc + fe) * p
        const sx = src.getContext('2d')
        sx.globalCompositeOperation = 'destination-in'
        const g = sx.createLinearGradient(edge - fe, 0, edge, 0)
        g.addColorStop(0, 'rgba(0,0,0,1)')
        g.addColorStop(1, 'rgba(0,0,0,0)')
        sx.fillStyle = g
        sx.fillRect(0, 0, src.width, src.height)
        sx.globalCompositeOperation = 'source-over'
      }
      const place = (img, alpha, scale) => {
        ctx.save()
        if (alpha !== undefined) ctx.globalAlpha *= alpha
        if (scale && scale !== 1) {
          ctx.translate(bb.x, bb.y)
          ctx.scale(scale, scale)
          ctx.translate(-bb.x, -bb.y)
        }
        if (ghost) ctx.globalCompositeOperation = ghost.op
        const quad = quadOf(it, bb, x0, y0, bw, bh)
        if (quad) drawMesh(img, quad, 10)
        else if (it.anim === 'wave' && it.__waveT >= 0) drawWave(img, it, x0, y0, bw, bh)
        else ctx.drawImage(img, x0, y0, bw, bh)
        ctx.restore()
      }
      if (it.echo) {
        const eo = it.echo === true ? {} : it.echo
        const es = Number(eo.scale) > 0 ? clamp(Number(eo.scale), 1.05, 4) : 1.6
        // 虚影比本体慢半拍长出来，之后跟着慢慢再放大一点（视差）
        const grow = 1 + (es - 1) * E.out(clamp01((it.__lt === undefined ? 99 : it.__lt) / 0.6))
        place(src, Number(eo.alpha) > 0 ? clamp(Number(eo.alpha), 0.03, 0.8) : 0.14, grow)
      }
      place(src, ghost ? ghost.alpha : undefined, 1)
    }
    /**
     * 元件在层坐标里要贴到哪个四边形上（缓冲四角 → 四点）：
     * tilt:{ x 后仰度, y 侧转度, to:{ x, y } 随这一镜慢慢转到 } —— 绕元件中心在 3D 里转、透视投影（焦距 1.4 倍长边）；
     * quad:[x0,y0, x1,y1, x2,y2, x3,y3] —— 画面比例的四个角（左上、右上、右下、左下），把元件钉进照片里的一块屏幕 / 一张纸（四角钉）。
     * 返回一个 (u, v) → [x, y] 的映射（u / v 是缓冲里的 0–1）；没有就 null。
     */
    function quadOf(it, bb, x0, y0, bw, bh) {
      if (Array.isArray(it.quad) && it.quad.length === 8 && it.quad.every((v) => Number.isFinite(Number(v)))) {
        const q = it.quad.map((v, i) => Number(v) * (i % 2 ? H : W))
        // 元件外框（不含留边）对到四点，留边按同一个映射往外推
        const H8 = squareToQuad(q)
        const ux = (u) => (x0 + u * bw - (bb.x - bb.w / 2)) / Math.max(1, bb.w)
        const vy = (v) => (y0 + v * bh - (bb.y - bb.h / 2)) / Math.max(1, bb.h)
        return (u, v) => H8(ux(u), vy(v))
      }
      if (!it.tilt) return null
      const t0 = typeof it.tilt === 'object' ? it.tilt : { x: Number(it.tilt) || 0 }
      const to = t0.to && typeof t0.to === 'object' ? t0.to : null
      const k = to ? E.smooth(clamp01((it.__lt === undefined ? 99 : it.__lt) / Math.max(0.2, Number(t0.sec) > 0 ? Number(t0.sec) : 2.4))) : 0
      const ax = ((lerp(Number(t0.x) || 0, to ? Number(to.x) || 0 : 0, k) * Math.PI) / 180)
      const ay = ((lerp(Number(t0.y) || 0, to ? Number(to.y) || 0 : 0, k) * Math.PI) / 180)
      if (Math.abs(ax) < 1e-4 && Math.abs(ay) < 1e-4) return null
      const f = Math.max(W, H) * 1.4
      const cx = bb.x
      const cy = bb.y
      return (u, v) => {
        let px = x0 + u * bw - cx
        let py = y0 + v * bh - cy
        let pz = 0
        // 先后仰（绕横轴）、再侧转（绕竖轴）
        const y1 = py * Math.cos(ax) - pz * Math.sin(ax)
        const z1 = py * Math.sin(ax) + pz * Math.cos(ax)
        const x2 = px * Math.cos(ay) + z1 * Math.sin(ay)
        const z2 = -px * Math.sin(ay) + z1 * Math.cos(ay)
        px = x2
        py = y1
        pz = z2
        const s = f / (f + pz)
        return [cx + px * s, cy + py * s]
      }
    }
    /** 单位正方形 → 任意四边形的投影映射（Heckbert）：四角钉 / 网格变形同一个数学 */
    function squareToQuad(q) {
      const [qx0, qy0, qx1, qy1, qx2, qy2, qx3, qy3] = q
      const dx1 = qx1 - qx2
      const dx2 = qx3 - qx2
      const dy1 = qy1 - qy2
      const dy2 = qy3 - qy2
      const sx = qx0 - qx1 + qx2 - qx3
      const sy = qy0 - qy1 + qy2 - qy3
      let g = 0
      let hh = 0
      if (Math.abs(sx) > 1e-9 || Math.abs(sy) > 1e-9) {
        const den = dx1 * dy2 - dx2 * dy1 || 1e-9
        g = (sx * dy2 - dx2 * sy) / den
        hh = (dx1 * sy - sx * dy1) / den
      }
      const a = qx1 - qx0 + g * qx1
      const b = qx3 - qx0 + hh * qx3
      const d = qy1 - qy0 + g * qy1
      const e2 = qy3 - qy0 + hh * qy3
      return (u, v) => {
        const wq = g * u + hh * v + 1
        return [(a * u + b * v + qx0) / wq, (d * u + e2 * v + qy0) / wq]
      }
    }
    /**
     * 网格贴图：图按 n×n 格子拆成三角形，每个三角形用仿射变换贴到映射后的位置（裁剪区往外扩半个像素，接缝不透光）。
     * 和时间线上的网格变形（fx-corner-warp / fx-mesh-warp）是同一个思路，只是这里画在 canvas 上。
     */
    function drawMesh(img, map, n) {
      const iw = img.width
      const ih = img.height
      const P = []
      for (let j = 0; j <= n; j += 1) for (let i = 0; i <= n; i += 1) P.push(map(i / n, j / n))
      const m = typeof ctx.getTransform === 'function' ? ctx.getTransform() : { a: 1, b: 0 }
      const grow = 0.7 / Math.max(0.2, Math.hypot(m.a, m.b))
      const tri = (a, b, c, ua, va, ub, vb, uc, vc) => {
        const mx = (a[0] + b[0] + c[0]) / 3
        const my = (a[1] + b[1] + c[1]) / 3
        const ex = (p) => {
          const dx = p[0] - mx
          const dy = p[1] - my
          const L = Math.hypot(dx, dy) || 1
          return [p[0] + (dx / L) * grow, p[1] + (dy / L) * grow]
        }
        const A = ex(a)
        const B = ex(b)
        const C = ex(c)
        const den = ua * (vc - vb) - ub * vc + uc * vb + (ub - uc) * va
        if (Math.abs(den) < 1e-9) return
        const t11 = -(va * (c[0] - b[0]) - vb * c[0] + vc * b[0] + (vb - vc) * a[0]) / den
        const t12 = (vb * c[1] + va * (b[1] - c[1]) - vc * b[1] + (vc - vb) * a[1]) / den
        const t21 = (ua * (c[0] - b[0]) - ub * c[0] + uc * b[0] + (ub - uc) * a[0]) / den
        const t22 = -(ub * c[1] + ua * (b[1] - c[1]) - uc * b[1] + (uc - ub) * a[1]) / den
        const dx = (ua * (vc * b[0] - vb * c[0]) + va * (ub * c[0] - uc * b[0]) + (uc * vb - ub * vc) * a[0]) / den
        const dy = (ua * (vc * b[1] - vb * c[1]) + va * (ub * c[1] - uc * b[1]) + (uc * vb - ub * vc) * a[1]) / den
        ctx.save()
        ctx.beginPath()
        ctx.moveTo(A[0], A[1])
        ctx.lineTo(B[0], B[1])
        ctx.lineTo(C[0], C[1])
        ctx.closePath()
        ctx.clip()
        ctx.transform(t11, t12, t21, t22, dx, dy)
        ctx.drawImage(img, 0, 0)
        ctx.restore()
      }
      for (let j = 0; j < n; j += 1) {
        for (let i = 0; i < n; i += 1) {
          const p00 = P[j * (n + 1) + i]
          const p10 = P[j * (n + 1) + i + 1]
          const p01 = P[(j + 1) * (n + 1) + i]
          const p11 = P[(j + 1) * (n + 1) + i + 1]
          const u0 = (i / n) * iw
          const u1 = ((i + 1) / n) * iw
          const v0 = (j / n) * ih
          const v1 = ((j + 1) / n) * ih
          tri(p00, p10, p11, u0, v0, u1, v0, u1, v1)
          tri(p00, p11, p01, u0, v0, u1, v1, u0, v1)
        }
      }
    }
    /**
     * 旗子 / 布 / 纸飘（anim:"wave"）：缓冲按竖条拆开，每条按正弦上下错开，离钉住那一边越远飘得越大；明暗跟着波峰走一点。
     * amp 幅度（元件高的比例，默认 0.05）、animSec 一个周期多久（默认 1.4）、count 一屏几个波（默认 1.6）、from:"none" 不钉边（整块飘）。
     */
    function drawWave(img, it, x0, y0, bw, bh) {
      const t = it.__waveT
      const amp = (Number(it.amp) > 0 ? clamp(Number(it.amp), 0.005, 0.3) : 0.05) * bh
      const per = Number(it.animSec) > 0 ? clamp(Number(it.animSec), 0.2, 8) : 1.4
      const waves = Number(it.count) > 0 ? clamp(Number(it.count), 0.3, 6) : 1.6
      const pin = it.from === 'none' ? 'none' : it.from === 'right' ? 'right' : 'left'
      const n = 48
      const sw = img.width / n
      const dw = bw / n
      // 刚开始飘的那半秒慢慢起来，不是一下子就满幅
      const ramp = E.smooth(clamp01(t / 0.5))
      for (let i = 0; i < n; i += 1) {
        const u = (i + 0.5) / n
        const k = pin === 'none' ? 1 : pin === 'left' ? u : 1 - u
        const ph = TAU * (u * waves - t / per)
        const dy = Math.sin(ph) * amp * k * ramp
        ctx.save()
        ctx.filter = `brightness(${(1 + 0.12 * Math.cos(ph) * k * ramp).toFixed(3)})`
        ctx.drawImage(img, i * sw, 0, sw + 0.6, img.height, x0 + i * dw, y0 + dy, dw + 0.6, bh)
        ctx.restore()
      }
    }

    /** 物件自己的动画里「加一层」的那几种：光晕 / 波纹（画在后面）、闪光 / 扫光（画在前面） */
    function drawFx(fx, bb, env) {
      const it = env.it
      const R = Math.max(bb.w, bb.h)
      ctx.save()
      if (fx.kind === 'glow') {
        const r = R * 0.8 * fx.amp
        const a = 0.34 + 0.14 * Math.sin((TAU * fx.t) / fx.sec)
        const col = strOf(it.color) || look.accent2 || '#ffd36b'
        const g = ctx.createRadialGradient(bb.x, bb.y, 0, bb.x, bb.y, r)
        g.addColorStop(0, rgba(col, a))
        g.addColorStop(0.55, rgba(col, a * 0.45))
        g.addColorStop(1, rgba(col, 0))
        ctx.fillStyle = g
        ctx.fillRect(bb.x - r, bb.y - r, r * 2, r * 2)
      } else if (fx.kind === 'ring') {
        const col = strOf(it.color) || look.accent
        for (let j = 0; j < 2; j += 1) {
          const k = (fx.t / fx.sec + j * 0.5) % 1
          const r = lerp(0.5, 1.35, E.out(k)) * (R / 2) * fx.amp
          ctx.strokeStyle = rgba(col, (1 - k) * 0.85)
          ctx.lineWidth = Math.max(1.5, 8 * unit * (1 - k))
          ctx.beginPath()
          ctx.arc(bb.x, bb.y, r, 0, TAU)
          ctx.stroke()
        }
      } else if (fx.kind === 'sparkle') {
        // 四颗四角星在边上轮流闪
        for (let j = 0; j < 4; j += 1) {
          const ph = (fx.t / fx.sec + j / 4) % 1
          const e = Math.sin(Math.PI * ph) ** 2
          if (e < 0.03) continue
          const a = TAU * (j / 4 + 0.13 + rsym(seed, (it.__salt || 0) * 7 + j, 79) * 0.1)
          const x = bb.x + Math.cos(a) * bb.w * 0.56
          const y = bb.y + Math.sin(a) * bb.h * 0.56
          const s = Math.min(bb.w, bb.h) * (0.05 + 0.06 * e) * fx.amp
          ctx.save()
          ctx.translate(x, y)
          ctx.rotate(ph * 0.6)
          ctx.shadowColor = rgba(look.accent2 || '#ffe08a', 0.9)
          ctx.shadowBlur = s * 1.2
          ctx.fillStyle = rgba('#ffffff', 0.95 * e)
          ctx.beginPath()
          ctx.moveTo(0, -s)
          ctx.quadraticCurveTo(s * 0.12, -s * 0.12, s, 0)
          ctx.quadraticCurveTo(s * 0.12, s * 0.12, 0, s)
          ctx.quadraticCurveTo(-s * 0.12, s * 0.12, -s, 0)
          ctx.quadraticCurveTo(-s * 0.12, -s * 0.12, 0, -s)
          ctx.fill()
          ctx.restore()
        }
      } else if (fx.kind === 'shine') {
        // 扫光：一条斜的亮带从左扫到右，只亮在物件本身上（先把物件单独画进一张小图当遮罩）
        const k = (fx.t % fx.sec) / 0.65
        if (k < 1) {
          const m = typeof ctx.getTransform === 'function' ? ctx.getTransform() : { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }
          let x0 = Infinity
          let y0 = Infinity
          let x1 = -Infinity
          let y1 = -Infinity
          for (const [px, py] of [[bb.x - bb.w * 0.6, bb.y - bb.h * 0.6], [bb.x + bb.w * 0.6, bb.y - bb.h * 0.6], [bb.x - bb.w * 0.6, bb.y + bb.h * 0.6], [bb.x + bb.w * 0.6, bb.y + bb.h * 0.6]]) {
            const sx = m.a * px + m.c * py + m.e
            const sy = m.b * px + m.d * py + m.f
            x0 = Math.min(x0, sx)
            y0 = Math.min(y0, sy)
            x1 = Math.max(x1, sx)
            y1 = Math.max(y1, sy)
          }
          x0 = Math.max(0, Math.floor(x0))
          y0 = Math.max(0, Math.floor(y0))
          x1 = Math.min(W, Math.ceil(x1))
          y1 = Math.min(H, Math.ceil(y1))
          if (x1 - x0 > 2 && y1 - y0 > 2) {
            const tmp = bufSized('shine', x1 - x0, y1 - y0)
            const x = tmp.getContext('2d')
            x.setTransform(1, 0, 0, 1, 0, 0)
            x.globalAlpha = 1
            x.globalCompositeOperation = 'source-over'
            x.filter = 'none'
            x.clearRect(0, 0, tmp.width, tmp.height)
            x.setTransform(m.a, m.b, m.c, m.d, m.e - x0, m.f - y0)
            COMPS[it.kind].draw(Object.assign({}, env, { ctx: x }))
            x.globalCompositeOperation = 'source-in'
            // 亮带：斜 20°、宽约物件的一成半，从左扫到右（渐变的轴是横的，带子才是窄的一条）
            const span = Math.max(bb.w, bb.h)
            const bx = bb.x - bb.w * 0.75 - span * 0.2 + E.smooth(k) * (bb.w * 1.5 + span * 0.4)
            const half = Math.max(bb.w * 0.09, span * 0.06)
            const ax = Math.cos((-20 * Math.PI) / 180)
            const ay = Math.sin((-20 * Math.PI) / 180)
            const g = x.createLinearGradient(bx - ax * half, bb.y - ay * half, bx + ax * half, bb.y + ay * half)
            g.addColorStop(0, 'rgba(255,255,255,0)')
            g.addColorStop(0.5, 'rgba(255,255,255,0.95)')
            g.addColorStop(1, 'rgba(255,255,255,0)')
            x.fillStyle = g
            x.fillRect(bb.x - bb.w, bb.y - bb.h, bb.w * 2, bb.h * 2)
            x.globalCompositeOperation = 'source-over'
            ctx.setTransform(1, 0, 0, 1, 0, 0)
            ctx.globalCompositeOperation = 'lighter'
            ctx.globalAlpha = clamp01(0.7 * fx.amp)
            ctx.filter = 'none'
            ctx.drawImage(tmp, 0, 0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0)
          }
        }
      }
      ctx.restore()
    }

    /** 缓冲：按名字留一张（尺寸变了就重设） */
    const bufs = new Map()
    function bufSized(name, w, h) {
      const ww = Math.max(1, Math.round(w))
      const hh = Math.max(1, Math.round(h))
      let c = bufs.get(name)
      if (!c) {
        c = document.createElement('canvas')
        bufs.set(name, c)
      }
      if (c.width !== ww || c.height !== hh) {
        c.width = ww
        c.height = hh
      }
      return c
    }
    const bufOf = (name) => bufSized(name, W, H)

    /**
     * 快速虚化：缩小到 1/k（k 跟着半径走）再在小图上 blur，画回去时放大 —— 大半径也只是一张小图的开销。
     * 小图四周先垫一圈拉伸的同一张图：糊到边上取到的是图自己，不会糊出一圈透明的边。返回小图（调用方按原尺寸画回去，拿到就画，下一次会被覆盖）。
     */
    function fastBlur(src, px) {
      const k = clamp(Math.floor(px / 3), 1, 8)
      const w = Math.max(1, Math.round(src.width / k))
      const h = Math.max(1, Math.round(src.height / k))
      const r = px / k
      const m = Math.ceil(r * 2.5)
      const pad = bufSized('blurPad', w + m * 2, h + m * 2)
      const p = pad.getContext('2d')
      p.setTransform(1, 0, 0, 1, 0, 0)
      p.globalAlpha = 1
      p.globalCompositeOperation = 'source-over'
      p.filter = 'none'
      p.clearRect(0, 0, pad.width, pad.height)
      p.drawImage(src, 0, 0, w + m * 2, h + m * 2)
      p.drawImage(src, m, m, w, h)
      const out = bufSized('blurOut', w, h)
      const x = out.getContext('2d')
      x.setTransform(1, 0, 0, 1, 0, 0)
      x.globalAlpha = 1
      x.globalCompositeOperation = 'source-over'
      x.clearRect(0, 0, w, h)
      x.filter = `blur(${r.toFixed(2)}px)`
      x.drawImage(pad, -m, -m)
      x.filter = 'none'
      return out
    }

    /** 一镜画进缓冲（opts.pre：整帧先套的变换 [a, b, c, d, e, f]；其余照 drawShot） */
    function renderShotTo(buf, shot, lt, opts) {
      const keep = ctx
      ctx = buf.getContext('2d')
      try {
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.globalAlpha = 1
        ctx.globalCompositeOperation = 'source-over'
        ctx.filter = 'none'
        ctx.clearRect(0, 0, W, H)
        if (!(opts && (opts.only || opts.skipBg))) {
          ctx.fillStyle = shot ? look.bg : '#000000'
          ctx.fillRect(0, 0, W, H)
        }
        if (shot) {
          if (opts && opts.pre) ctx.setTransform(opts.pre[0], opts.pre[1], opts.pre[2], opts.pre[3], opts.pre[4], opts.pre[5])
          drawLive(shot, lt, opts)
        }
      } finally {
        ctx = keep
      }
      return buf
    }
    /** 在当前画布上画一镜的这一刻（镜头内秒数，按一拍二取整）；没有这一镜（第一镜之前）画黑 */
    function drawLive(shot, lt, opts) {
      if (!shot) {
        ctx.save()
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.fillStyle = '#000000'
        ctx.fillRect(0, 0, W, H)
        ctx.restore()
        return null
      }
      const l = clamp(lt, 0, shot.d)
      return drawShot(shot, l, koma > 0 ? Math.floor(l * koma + 1e-6) / koma : l, sheet.shots[shot.index + 1] || null, opts)
    }

    /**
     * 上一镜的最后一张 / 下一镜的第一张（屏幕里放 content:"prev" / "next"）：画一次存起来；用到视频的那几镜每次重画（视频在走）。
     * 屏幕里套屏幕最多套两层。
     */
    const stills = new Map()
    const stillReady = new Set()
    const stillActive = new Set()
    const stillRecent = []
    let stillDepth = 0
    const usesVideo = (shot) => (shot.bg.kind === 'asset' && videoKeys.has(String(shot.bg.asset))) || shot.items.some((it) => it.asset && videoKeys.has(String(it.asset)))
    const hasLiveVideo = (shot) => {
      if (shot.bg.kind === 'asset' && clips.has(`${shot.index}|${String(shot.bg.asset)}`)) return true
      return shot.items.some((it) => it.asset && clips.has(`${shot.index}|${String(it.asset)}`))
    }
    const touchStill = (key) => {
      const at = stillRecent.indexOf(key)
      if (at >= 0) stillRecent.splice(at, 1)
      stillRecent.push(key)
      // 全分辨率 canvas 很贵：只留最近 4 张；旧的静图需要时重画，视频释放后当前屏幕那张会因持续调用一直在 LRU 尾部。
      while (stillRecent.length > 4) {
        const old = stillRecent.shift()
        if (stillActive.has(old)) {
          stillRecent.push(old)
          break
        }
        stillReady.delete(old)
        stills.delete(old)
      }
    }
    function stillOf(index, which) {
      const shot = sheet.shots[index]
      if (!shot) return null
      const key = `${index}|${which}`
      // A→B→A 之类互相引用：不能把正在画的半成品 canvas 递归塞回来；这一层画明确的空屏 / 渐变占位。
      if (stillActive.has(key)) return null
      let buf = stills.get(key)
      // 视频还在解码器里就继续画（屏幕里是会动的）；过渡余量结束、视频释放后保留最后缓存的一张，不退成纸纹兜底。
      if (buf && stillReady.has(key) && (!usesVideo(shot) || stillDepth > 0 || !hasLiveVideo(shot))) {
        touchStill(key)
        return buf
      }
      if (stillDepth > 1) return null
      if (!buf) {
        buf = document.createElement('canvas')
        buf.width = W
        buf.height = H
        stills.set(key, buf)
      }
      stillDepth += 1
      stillActive.add(key)
      let complete = false
      try {
        renderShotTo(buf, shot, which === 'first' ? 0 : Math.max(0, shot.d - 1e-3))
        complete = true
      } finally {
        stillActive.delete(key)
        stillDepth -= 1
      }
      if (complete) {
        stillReady.add(key)
        touchStill(key)
      } else {
        stillReady.delete(key)
        stills.delete(key)
      }
      return complete ? buf : null
    }

    // ── 深度生长：派生近度 PNG → 屏幕坐标分层 → 遮罩缓存 ─────────
    const depthPrepared = new Map()
    const depthRecent = []
    const depthWarned = new Set()
    const rememberDepth = (key, value) => {
      depthPrepared.set(key, value)
      const at = depthRecent.indexOf(key)
      if (at >= 0) depthRecent.splice(at, 1)
      depthRecent.push(key)
      // 每一拍的屏幕 mask 不一样；只留最近三拍，1080p/4K 也不会随镜头数一直涨内存。
      while (depthRecent.length > 3) depthPrepared.delete(depthRecent.shift())
      return value
    }

    /** 深度图按这一镜的照片底一模一样地 cover / 跟镜头变换，再缩到长边 360 读 R 通道。 */
    function depthFor(shot, lt) {
      const key = strOf(shot.bg.__depthAsset)
      if (!key || shot.bg.depthGrow === false) return null
      // 深度图和照片必须取同一个量化时刻：roll / dolly / focus 拍子在动时，mask 才不会切到邻近景物。
      const tq = koma > 0 ? Math.floor(clamp(lt, 0, shot.d) * koma + 1e-6) / koma : clamp(lt, 0, shot.d)
      const cacheKey = `${shot.index}|${key}|${Math.round(Number(shot.bg.depthBands) || 4)}|${Math.round(tq * animFps)}`
      if (depthPrepared.has(cacheKey)) return depthPrepared.get(cacheKey)
      const depthImg = img(key)
      if (!depthImg) {
        if (!depthWarned.has(key)) {
          depthWarned.add(key)
          warn(`图文片场景：第 ${shot.index + 1} 镜的深度图「${key}」读不到，万物生长按网格兜底`)
        }
        rememberDepth(cacheKey, null)
        return null
      }
      try {
        // 用同一份 drawBg（同一 cover、出血、镜头）画深度图，mask 才和最终照片严丝合缝。
        const depthShot = Object.assign({}, shot, { bg: Object.assign({}, shot.bg, { asset: key, __treat: 'none', tint: undefined, tint2: undefined }) })
        const full = renderShotTo(bufOf('depthFrame'), depthShot, tq, { only: 'bg' })
        const maxSide = 280
        const sc = Math.min(1, maxSide / Math.max(W, H))
        const dw = Math.max(16, Math.round(W * sc))
        const dh = Math.max(16, Math.round(H * sc))
        const small = bufSized('depthSmall', dw, dh)
        const sx = small.getContext('2d', { willReadFrequently: true })
        sx.setTransform(1, 0, 0, 1, 0, 0)
        sx.globalAlpha = 1
        sx.globalCompositeOperation = 'source-over'
        sx.filter = 'none'
        sx.clearRect(0, 0, dw, dh)
        sx.drawImage(full, 0, 0, dw, dh)
        const rgba = sx.getImageData(0, 0, dw, dh).data
        const near = new Uint8Array(dw * dh)
        for (let p = 0, q = 0; p < near.length; p += 1, q += 4) near[p] = rgba[q]
        const bands = clamp(Math.round(Number(shot.bg.depthBands) || 4), 2, 6)
        const layers = growLayersFromNearness(near, dw, dh, { bands })
        if (layers.elems.length < 2) {
          if (!depthWarned.has(key)) {
            depthWarned.add(key)
            warn(`图文片场景：第 ${shot.index + 1} 镜的深度图只分出 ${layers.elems.length} 块，万物生长按网格兜底`)
          }
          depthPrepared.set(cacheKey, null)
          return null
        }
        const prep = { layers, masks: new Array(layers.elems.length).fill(null), key }
        rememberDepth(cacheKey, prep)
        return prep
      } catch (err) {
        if (!depthWarned.has(key)) {
          depthWarned.add(key)
          warn(`图文片场景：第 ${shot.index + 1} 镜的深度图没分成景物（${(err && err.message) || err}），万物生长按网格兜底`)
        }
        rememberDepth(cacheKey, null)
        return null
      }
    }

    /** 一块景物的二值遮罩（深度图尺寸）；向四边扩 1 px，落定以后块与块之间没有抗锯齿缝。 */
    function depthMask(prep, k) {
      if (prep.masks[k]) return prep.masks[k]
      const { w, h, labels } = prep.layers
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      const x = c.getContext('2d')
      const data = x.createImageData(w, h)
      const d = data.data
      for (let y = 0; y < h; y += 1) {
        for (let xx = 0; xx < w; xx += 1) {
          const p = y * w + xx
          const on =
            labels[p] === k ||
            (xx > 0 && labels[p - 1] === k) ||
            (xx + 1 < w && labels[p + 1] === k) ||
            (y > 0 && labels[p - w] === k) ||
            (y + 1 < h && labels[p + w] === k)
          if (!on) continue
          const q = p * 4
          d[q] = d[q + 1] = d[q + 2] = d[q + 3] = 255
        }
      }
      x.putImageData(data, 0, 0)
      prep.masks[k] = c
      return c
    }

    /**
     * 把已经按镜头画好的照片底按真实深度一块块从底边升起。返回 true = 用了深度；false = 调用方走网格兜底。
     * 远层先画、近层后画；近处先启动，天空最后。全部落定时直接画原底，最后一帧没有接缝 / 像素跳变。
     */
    function paintDepthGrow(bg, prep, age, growSec, spec) {
      if (!prep || !prep.layers.elems.length) return false
      const { w, h, elems } = prep.layers
      const order = spec.depthOrder === 'far' ? 'far' : 'near'
      const speed = clamp(Number(spec.depthSpeed) || 1, 0.25, 4)
      const timing = growSchedule(elems.map((e) => (e.y0 / h) * H), H, growSec, { order, speed })
      const offsets = timing.map((t) => growOffsetAt(t, age))
      if (offsets.every((o) => o === 0)) {
        ctx.drawImage(bg, 0, 0)
        return true
      }
      if (offsets.every((o) => o === null)) return true
      const layer = bufOf('depthLayer')
      const lx = layer.getContext('2d')
      const blur = clamp(spec.depthBlur === undefined ? 1 : Number(spec.depthBlur) || 0, 0, 3)
      const shutter = blur / animFps
      const pxStep = Math.max(2, H / 360)
      // elems 是近 → 远；远的先画，近的压在上面。
      for (let k = elems.length - 1; k >= 0; k -= 1) {
        const off = offsets[k]
        if (off === null) continue
        lx.setTransform(1, 0, 0, 1, 0, 0)
        lx.globalAlpha = 1
        lx.globalCompositeOperation = 'copy'
        lx.filter = 'none'
        lx.drawImage(bg, 0, 0)
        lx.globalCompositeOperation = 'destination-in'
        lx.drawImage(depthMask(prep, k), 0, 0, w, h, 0, 0, W, H)
        lx.globalCompositeOperation = 'source-over'
        if (off === 0 || shutter <= 0) {
          ctx.drawImage(layer, 0, off)
          continue
        }
        const a = growOffsetAt(timing[k], age - shutter / 2)
        const b = growOffsetAt(timing[k], age + shutter / 2)
        const ay = a === null ? timing[k].travel : a
        const by = b === null ? timing[k].travel : b
        const samples = Math.round(clamp(Math.ceil(Math.abs(ay - by) / pxStep), 1, 12))
        if (samples <= 1) {
          ctx.drawImage(layer, 0, off)
          continue
        }
        ctx.save()
        ctx.globalCompositeOperation = 'lighter'
        ctx.globalAlpha = 1 / samples
        for (let j = 0; j < samples; j += 1) {
          const at = age - shutter / 2 + (shutter * (j + 0.5)) / samples
          ctx.drawImage(layer, 0, growOffsetAt(timing[k], at) ?? timing[k].travel)
        }
        ctx.restore()
      }
      return true
    }

    /**
     * 画一镜。opts：
     * - noGuard：不兜安全区（推进物件冲出画面那一下）；
     * - only：只画这一个元件（__key；前景划过要单独拿上一镜的那个物件当前景）、'bg' 只画底；
     * - record：Map，记下每个元件画的那一刻的屏幕变换（穿越要按物件的轮廓开窗、匹配剪要对齐主体）。
     */
    function drawShot(shot, lt, ltq, next, opts) {
      const noGuard = !!(opts && opts.noGuard)
      const only = opts && opts.only ? String(opts.only) : ''
      const skipBg = !!(opts && opts.skipBg)
      const record = opts && opts.record instanceof Map ? opts.record : null
      // 眨眼 / 白闪：前 2 帧纯色（按真实帧数，不按一拍二取整 —— 黑场就是两帧）
      if ((shot.trans === 'blink' || shot.trans === 'white') && lt * fps < 2 - 1e-6 && !only) {
        ctx.fillStyle = shot.trans === 'blink' ? '#000000' : '#ffffff'
        ctx.fillRect(0, 0, W, H)
        return null
      }
      const p = clamp01(ltq / Math.max(0.05, shot.d))
      const wh = whipOf(shot, ltq, next)
      const S = Math.min(W, H)
      // 冲击震动（砸下 / 印章落地）：整屏一起抖，近的层抖得多一点
      const sh = shakeAt(shot.shakes, ltq, S, seed, shot.index)
      /** 景深：对焦面跟着镜头的拍子走，离它越远越虚（px） */
      const zf = shot.dof > 0 && shot.focus ? focusDepthAt(shot.focus, ltq) : 1
      const dofPx = (rate) => (shot.dof > 0 ? Math.min(S * 0.025, shot.dof * Math.abs(Math.log(Math.max(0.05, rate) / zf)) * 0.03 * S) : 0)
      /**
       * 每一层：镜头变换 + 甩镜位移。甩镜也按层倍率走（近的走得快），但底至少走 0.6 ——
       * 底只走 0.35 的话甩镜时它几乎不动，看起来像字在飞而不是镜头在甩。
       */
      const whipAt = (rate) => {
        const wr = Math.max(0.6, rate)
        return { x: wh.u.x * wh.off * wr * W, y: wh.u.y * wh.off * wr * H }
      }
      const apply = (tr, rate) => {
        const w = whipAt(rate)
        const k = sh ? Math.max(0.6, rate) : 0
        ctx.translate(W / 2 + tr.x + w.x + (sh ? sh.x * k : 0), H / 2 + tr.y + w.y + (sh ? sh.y * k : 0))
        ctx.rotate((((tr.r || 0) + (sh ? sh.r : 0)) * Math.PI) / 180)
        ctx.scale(tr.s, tr.s)
        ctx.translate(-W / 2 - (tr.lx || 0), -H / 2 - (tr.ly || 0))
      }
      // 这一镜的视频素材优先（每镜一个 <video>，按这一镜的起点从头播），其余照旧取图片（按各自的调色取做好的那张）
      const clipOf = (key) => (key && clips.get(`${shot.index}|${String(key)}`)) || null
      const shotImg = (key) => clipOf(key) || img(key)

      // ① 底（大画布的底在远处：BOARD.bgZ；老口径 0.35）。景深开着、底离对焦面远：先画进缓冲再整张糊（一块块分开糊会糊出接缝）
      const bgRate = bgRateOf(shot)
      const bgBlur = only && only !== 'bg' ? 0 : dofPx(bgRate)
      /** 景深开着、底离对焦面远：先画进缓冲再整张糊（一块块分开糊会糊出接缝）；抠出来的前景（bg.front）照同一个糊法 */
      const blurredBg = (fn) => {
        if (bgBlur > 0.6) {
          const keep = ctx
          const buf = bufOf('dofBg')
          ctx = buf.getContext('2d')
          try {
            ctx.setTransform(1, 0, 0, 1, 0, 0)
            ctx.globalAlpha = 1
            ctx.globalCompositeOperation = 'source-over'
            ctx.filter = 'none'
            ctx.clearRect(0, 0, W, H)
            fn()
          } finally {
            ctx = keep
          }
          ctx.drawImage(fastBlur(buf, bgBlur), 0, 0, W, H)
        } else fn()
      }
      if (!skipBg && (!only || only === 'bg')) blurredBg(drawBg)
      /**
       * 第七版：一镜里换底（bg.swap）—— 人 / 物件 / 字一个像素都不动，只有后面的底换掉。
       * 换的那一下：cut 硬换 / blocks 半透明色块跳 4 下（色块盖住换的那一刻）/ ink 墨团从一角涌过来 / sweep 一道光扫过 / negative 负片 / flash 白闪。
       */
      function drawBg() {
        const sw = bgSwapAt(shot.bg, ltq)
        if (!sw) {
          drawBgSpec(shot.bg)
          return
        }
        const { prev, cur, k, fx } = sw
        if (k >= 1 || fx === 'cut' || fx === 'blocks' || fx === 'negative' || fx === 'flash') {
          drawBgSpec(cur)
          if (k < 1) {
            ctx.save()
            if (fx === 'blocks') {
              // 四个象限轮着跳（左上 → 右下 → 右上 → 左下），每一下一块，半透明正片叠底
              const q = [[0, 0, 0.5, 0.42], [0.5, 0.52, 0.5, 0.48], [0.5, 0, 0.5, 0.5], [0, 0.48, 0.5, 0.52]][Math.min(3, Math.floor(k * 4))]
              ctx.globalCompositeOperation = 'multiply'
              ctx.fillStyle = rgba(colorOf(cur.color || cur.transColor, look, look.accent), 0.78)
              ctx.fillRect(q[0] * W, q[1] * H, q[2] * W, q[3] * H)
            } else if (fx === 'negative') {
              ctx.globalCompositeOperation = 'difference'
              ctx.fillStyle = '#ffffff'
              ctx.fillRect(0, 0, W, H)
            } else if (fx === 'flash') {
              ctx.fillStyle = rgba('#ffffff', 1 - k)
              ctx.fillRect(0, 0, W, H)
            }
            ctx.restore()
          }
          return
        }
        drawBgSpec(prev)
        ctx.save()
        ctx.beginPath()
        if (fx === 'ink') {
          // 墨团 / 烟从右上角涌过来：一圈不规则的边，半径随时间长到盖满对角线
          const ox = cur.from === 'tl' || cur.from === 'bl' ? 0 : W
          const oy = cur.from === 'bl' || cur.from === 'br' ? H : 0
          const R = Math.hypot(W, H) * 1.15 * E.smooth(k)
          const n = 44
          for (let i = 0; i <= n; i += 1) {
            const a = (i / n) * TAU
            const wob = 1 + 0.16 * Math.sin(a * 5 + k * 7) + 0.09 * Math.sin(a * 11 - k * 5) + 0.05 * rsym(seed, shot.index * 61 + i, 181)
            const px = ox + Math.cos(a) * R * wob
            const py = oy + Math.sin(a) * R * wob
            if (i) ctx.lineTo(px, py)
            else ctx.moveTo(px, py)
          }
          ctx.closePath()
        } else {
          // sweep：一道竖的亮光从左往右扫，扫过的地方换成新的底
          const bx = lerp(-W * 0.15, W * 1.15, E.smooth(k))
          ctx.rect(-W, -H, bx + W, H * 3)
        }
        ctx.clip()
        drawBgSpec(cur)
        ctx.restore()
        if (fx === 'sweep') {
          const bx = lerp(-W * 0.15, W * 1.15, E.smooth(k))
          ctx.save()
          ctx.globalCompositeOperation = 'screen'
          const g = ctx.createLinearGradient(bx - W * 0.12, 0, bx + W * 0.04, 0)
          g.addColorStop(0, 'rgba(255,255,255,0)')
          g.addColorStop(0.75, 'rgba(255,255,255,0.85)')
          g.addColorStop(1, 'rgba(255,255,255,0)')
          ctx.fillStyle = g
          ctx.fillRect(bx - W * 0.12, 0, W * 0.16, H)
          ctx.restore()
        }
      }
      /** 抠出来盖在字上面的前景（bg.front）：这一刻的底是哪一张，就用那一张的前景 */
      function frontKeyNow() {
        const sw = bgSwapAt(shot.bg, ltq)
        const spec = sw ? (sw.k >= 0.5 || sw.fx === 'cut' ? sw.cur : sw.prev) : shot.bg
        // 换成程序底（条纹 / 纯色卡……）时前景照样留着：人不动、只有后面的底换掉；调色跟着抠出它的那张照片
        if (!spec.__front) return null
        return { key: String(spec.__front), spec: spec.kind === 'asset' ? spec : Object.assign({}, spec, { __treat: shot.bg.__treat }) }
      }
      function drawBgFront() {
        const f = frontKeyNow()
        if (!f) return
        const im = clipOf(f.key) || imgAs(f.key, f.spec.__treat)
        if (!im) return
        blurredBg(() => drawBgSpec(Object.assign({}, f.spec, { __frontImg: im })))
      }
      function drawBgSpec(spec) {
        ctx.save()
        const bgTr = layerTf(shot, ltq, bgRate, next)
        apply(bgTr, bgRate)
        ctx.translate(W / 2, H / 2)
        ctx.scale(BG_BLEED, BG_BLEED)
        ctx.translate(-W / 2, -H / 2)
        /**
         * 底的随机按「这一镜」走：以前整个场景共用一个种子（而且默认值全片一样），
         * 每一镜程序生成的天空、绒毛、波纹都一模一样 —— 换镜头像没换。bg.seed 可以手写钉住。
         */
        const bgSeed = Number.isFinite(Number(spec.seed)) ? Number(spec.seed) >>> 0 : (seed + (shot.index + 1) * 7919) >>> 0
        const bgEnv = { ctx, W, H, look, seed: bgSeed, spec, img: (key) => clipOf(key) || imgAs(key, spec.__treat), tex: texOf }
        const wb = whipAt(bgRate)
        const tiles = bgTiles(bgTr, wb.x, wb.y)
        // 前景（bg.front）：和底同一个变换、同一个「填满」范围，只画抠出来的那张 —— 和后面的照片严丝合缝
        if (spec.__frontImg) {
          paintCover(Object.assign({}, bgEnv, { area: tiles.area, extent: shot.__bgExtent }), spec.__frontImg)
          ctx.restore()
          return
        }
        /**
         * 真实材质 / 照片：贴图按格子铺满镜头看得到的那一块（无缝贴图不用镜像）；照片和天空按整镜镜头走过的范围「填满」，
         * 范围外面（甩镜那几帧）按填满的那张镜像拼 —— 一张图画完，没有接缝。
         */
        const B = BGS[spec.kind]
        const real = B.tiled ? Boolean(texOf(B.tex)) : B.cover ? Boolean(spec.kind === 'asset' ? bgEnv.img(spec.asset) : texOf(B.tex)) : false
        if (real) {
          B.draw(Object.assign({}, bgEnv, { area: tiles.area, extent: shot.__bgExtent }))
          ctx.restore()
        }
        /**
         * 程序画的底（或者贴图没加载出来）：镜头看得到哪几块就补哪几块 —— 聚焦跟拍摇到画外的元件、推镜穿越从远处冲进来、甩镜推开很远，
         * 都会看到底本身以外的地方。补的是镜像拼接的底（镜像拼接没有接缝），镜头穿过的就是一整片。
         */
        const blocks = []
        if (real) tiles.i1 = tiles.i0 - 1
        for (let j = tiles.j0; j <= tiles.j1; j += 1) for (let i = tiles.i0; i <= tiles.i1; i += 1) blocks.push([i, j])
        /**
         * 拼过去的块先画、各往外多画约 2 像素，底本身最后画。
         * 两块刚好对缝的话，接缝两边都是抗锯齿的半透明边，叠出来是一条透光的细线
         * （出图台第一版：镜头往下跟到标签卡，画面底部横着一道线）。
         */
        blocks.sort((a, b) => (a[0] === 0 && a[1] === 0 ? 1 : 0) - (b[0] === 0 && b[1] === 0 ? 1 : 0))
        for (const [i, j] of blocks) {
          ctx.save()
          if (i !== 0 || j !== 0) {
            const fx = ((i % 2) + 2) % 2 === 1
            const fy = ((j % 2) + 2) % 2 === 1
            ctx.translate(i * W + (fx ? W : 0), j * H + (fy ? H : 0))
            ctx.scale(fx ? -1 : 1, fy ? -1 : 1)
            ctx.translate(W / 2, H / 2)
            ctx.scale(1 + 4 / W, 1 + 4 / H)
            ctx.translate(-W / 2, -H / 2)
          }
          ctx.beginPath()
          ctx.rect(0, 0, W, H)
          ctx.clip()
          BGS[spec.kind].draw(bgEnv)
          ctx.restore()
        }
        if (!real) ctx.restore()
      }
      if (only === 'bg') return wh
      /** 抠出来的前景压在哪一层后面（默认 fg：压住大字、在遮挡层 / 前景道具下面） */
      const frontLayer = LAYERS[shot.bg.frontAbove] ? shot.bg.frontAbove : 'fg'
      const hasFront = !only && !skipBg && (shot.bg.__front || (shot.bg.swap || []).some((x) => x.__front))

      // ② 元件：按层分组画，同层按给的顺序；遮挡层永远最后
      // 每个元件的视差倍率：老口径按层，大画布按组的远近（同一组一起走）。同一个倍率的变换只算一次
      const trByRate = new Map()
      const tfFor = (k) => {
        if (!trByRate.has(k)) trByRate.set(k, layerTf(shot, ltq, k, next))
        return trByRate.get(k)
      }
      for (const layer of LAYER_KEYS) {
        const list = shot.items.filter((it) => it.layer === layer)
        // 第七版：照片 / 视频底里抠出来的主体（bg.front）压在这一层的元件上面 —— 字插在人 / 山 / 楼 / 机器后面
        if (hasFront && LAYER_KEYS.indexOf(layer) === LAYER_KEYS.indexOf(frontLayer) + 1) drawBgFront()
        for (const raw of list) {
          if (only && raw.__key !== only) continue
          const rate = rateNumOf(raw, shot.board)
          const tr = tfFor(rate)
          const local = ltq - raw.delay
          if (local < 0) continue
          // 出场：走完了就不画了（镜内换图换下去的那张）；虚化退后（stay）走完了照样画、停在退后的样子
          const exQ = raw.out && ltq >= raw.outAt ? clamp01((ltq - raw.outAt) / raw.outSec) : 0
          if (raw.out && exQ >= 1 && !EXITS[raw.out].stay) continue
          const ip = clamp01(local / raw.inSec)
          const salt = shot.index * 37 + (raw.__salt || 0)
          const en = enterOf(raw.enter, ip, raw, seed, salt)
          const extra = {
            __p: clamp01(local / Math.max(0.05, raw.drawSec || raw.inSec)),
            __lt: local,
            // 第七版：签名写出来的进度、旗子飘了多久（缓冲后处理用，见 postDraw）
            __wipeP: raw.enter === 'write' ? ip : 1,
            __waveT: raw.anim === 'wave' && Number.isFinite(raw.animAt) ? ltq - raw.animAt : -1
          }
          if (ENTERS[raw.enter] && ENTERS[raw.enter].reveal) extra.__chars = revealCount(raw, local)
          if (Number.isFinite(raw.markAt)) extra.__mark = clamp01((ltq - raw.markAt) / raw.markSec)
          const it = Object.assign({}, raw, extra)
          /**
           * 待机小动作（呼吸 / 漂 / 摆）和出场：绕元件自己的中心（摆是绕上沿）。圈注跟着它圈住的那个元件动（同一个中心、同一个相位）。
           * 待机按镜头时间走、随进场渐入：刚弹出来的那几帧不晃。
           */
          const host = raw.__follow || raw
          const hostIp = raw.__follow ? clamp01((ltq - host.delay) / host.inSec) : ip
          // 元件在层坐标里的外框（支点、露出的范围、出场 / 待机 / 自己的动画都绕它）
          const bb = itemBox(host, W, H, host.kind === 'sticker' ? shotImg(host.asset) : null)
          ctx.save()
          apply(tr, rate)
          // 擦出 / 圆形展开 / 冒出：露出的范围裁在层坐标里（元件自己在动，范围不跟着动）
          if (en.clip) clipEnter(en.clip, bb)
          ctx.globalAlpha = en.a
          // 元件自己的持续运动：grow 一边放大、spin 自转（和镜头叠加，这就是「各层速度不同」）
          const grow = 1 + (Number(raw.grow) || 0) * p
          const spin = (Number(raw.spin) || 0) * p
          const cx = W * (raw.x === undefined ? 0.5 : raw.x)
          const cy = H * (raw.y === undefined ? 0.5 : raw.y)
          ctx.translate(cx + en.dx * W, cy + en.dy * H + (en.emerge ? en.emerge * bb.h * 1.04 : 0))
          ctx.rotate((((raw.rot || 0) + spin + en.rot) * Math.PI) / 180)
          ctx.scale(grow * en.s, grow * en.s)
          // 绕支点的单向缩放 / 转（掉落压扁、展开、翻入、摆入）
          if (en.sx !== 1 || en.sy !== 1 || en.prot) {
            const P = pivotPt(bb, en.pivot)
            ctx.translate(P.x - cx, P.y - cy)
            if (en.prot) ctx.rotate((en.prot * Math.PI) / 180)
            ctx.scale(en.sx, en.sy)
            ctx.translate(cx - P.x, cy - P.y)
          }
          const idle = raw.idle && raw.idle !== 'none' ? idleOf(raw.idle, ltq, raw, seed, salt) : null
          let exBlur = 0
          if (idle || exQ > 0) {
            const ox = bb.x - cx
            const oy = bb.y - cy
            ctx.translate(ox, oy)
            if (idle) {
              const k = hostIp * hostIp * (3 - 2 * hostIp)
              if (idle.pivotTop) {
                ctx.translate(0, -bb.h / 2)
                ctx.rotate((idle.rot * k * Math.PI) / 180)
                ctx.translate(0, bb.h / 2)
              } else {
                ctx.translate(0, idle.dy * H * k)
                ctx.rotate((idle.rot * k * Math.PI) / 180)
                const s = 1 + (idle.s - 1) * k
                ctx.scale(s, s)
              }
            }
            if (exQ > 0) {
              const ex = exitOf(raw.out, exQ, raw, seed, salt)
              ctx.globalAlpha *= ex.a
              ctx.translate(ex.dx * W, ex.dy * H)
              ctx.rotate((ex.rot * Math.PI) / 180)
              ctx.scale(ex.s, ex.s)
              exBlur = ex.blur || 0
            }
            ctx.translate(-ox, -oy)
          }
          ctx.translate(-cx, -cy)
          // 屏幕上兜一次（出场的时候慢慢放手，不然往外飞会被拽回来）；圈注按它圈住的那个元件兜，两个才对得齐
          if (!noGuard) guardItem(host, hostIp * (1 - exQ), shotImg)
          const treat = raw.__treat
          const env = {
            ctx, W, H, look, seed, it, kit, unit, salt,
            img: (key) => clipOf(key) || imgAs(key, treat),
            frame: (which) => stillOf(which === 'next' ? shot.index + 1 : shot.index - 1, which === 'next' ? 'first' : 'last')
          }
          if (record) record.set(raw.__key, { m: typeof ctx.getTransform === 'function' ? ctx.getTransform() : { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }, it, env, bb, alpha: ctx.globalAlpha })
          // 虚：入场的虚 + 前景道具 / 手写的 blur + 景深
          const blurPx = Math.min(S * 0.045, en.blur * S + (raw.__defocus || 0) * NEAR_BLUR * S + dofPx(rate) + exBlur * S)
          const base = filterOf(blurPx, en.bright, en.sat, en.chroma)
          const an = raw.anim && Number.isFinite(raw.animAt) ? animState(raw, ltq - raw.animAt, bb, W, H, seed, salt) : null
          if (en.tiles) drawTiles(env, bb, en.tiles.k, base, seed, salt)
          else drawWithAnim(env, bb, an, base, blurPx, en)
          ctx.filter = 'none'
          ctx.restore()
        }
      }

      if (hasFront && frontLayer === LAYER_KEYS[LAYER_KEYS.length - 1]) drawBgFront()
      // ③ 白闪的尾巴（2 帧白之后不再画东西）—— 这里不需要；甩镜拖影交给 draw() 在整帧上做
      return wh
    }

    /** 层坐标里的一点在屏幕上落在哪（和 drawShot 的 apply 同一个公式，甩镜位移不算） */
    function screenOf(tf, px, py) {
      const a = ((tf.r || 0) * Math.PI) / 180
      const vx = px - W / 2 - (tf.lx || 0)
      const vy = py - H / 2 - (tf.ly || 0)
      return { x: W / 2 + tf.x + tf.s * (vx * Math.cos(a) - vy * Math.sin(a)), y: H / 2 + tf.y + tf.s * (vx * Math.sin(a) + vy * Math.cos(a)) }
    }

    /**
     * 推进物件（出）：这一镜最后 0.45 秒，冲着下一镜指定的那个物件越推越快、放到约 5 倍，物件同时被拉到画面正中。
     * 返回整帧的预变换 { s, e, f }（屏幕 = s·p + (e, f)），没在推就是 null。
     */
    function zoomOutOf(shot, ltq, next) {
      const outSec = Math.min(ZOOMIN_OUT_SEC, shot.d * 0.5)
      const r = shot.d - ltq
      if (r >= outSec) return null
      const k = E.in(clamp01(1 - r / outSec))
      const s = Math.exp(Math.log(ZOOMIN_TO) * k)
      let sx = W / 2
      let sy = H / 2
      const it = next.zoomFrom
      if (it) {
        const b = itemBox(it, W, H, it.kind === 'sticker' ? img(it.asset) : null)
        const p = screenOf(layerTf(shot, ltq, rateNumOf(it, shot.board), next), b.x, b.y)
        sx = p.x
        sy = p.y
      }
      return { s, e: lerp(sx, W / 2, k) - s * sx, f: lerp(sy, H / 2, k) - s * sy, k }
    }

    /**
     * 撕纸：上一镜的最后一张画面（定格）从左往右被撕开 —— 撕边略斜、锯齿状，边上露一条白色纸芯、在这一镜上投一道影子。
     * 上一镜要先画进缓冲：drawShot 画在哪由 ctx 决定，这里临时把 ctx 换成缓冲的，画完换回来。
     */
    let tearBuf = null
    function tearOver(prev, shot, ltq) {
      const q = clamp01(ltq / TEAR_SEC)
      if (q >= 1) return
      if (!tearBuf) {
        tearBuf = document.createElement('canvas')
        tearBuf.width = W
        tearBuf.height = H
      }
      const keep = ctx
      ctx = tearBuf.getContext('2d')
      try {
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.globalAlpha = 1
        ctx.globalCompositeOperation = 'source-over'
        ctx.filter = 'none'
        ctx.clearRect(0, 0, W, H)
        const pl = Math.max(0, prev.d - 1e-3)
        drawShot(prev, pl, koma > 0 ? Math.floor(pl * koma + 1e-6) / koma : pl, shot)
      } finally {
        ctx = keep
      }
      const k = q < 0.5 ? 2 * q * q : 1 - 2 * (1 - q) ** 2
      const xc = lerp(-0.14 * W, 1.14 * W, k)
      const slant = (x, y) => [xc + x + (y / H - 0.5) * W * 0.22, y]
      const edge = tornEdge(0, H, W * 0.014, H * 0.022, seed, shot.index + 1).map(([x, y]) => slant(x, y))
      // 纸芯外沿：比撕边再往里一点、自己再抖一下
      const core = tornEdge(W * 0.012, H, W * 0.008, H * 0.018, seed, shot.index + 101).map(([x, y]) => slant(x, y))
      const region = (pts) => {
        ctx.beginPath()
        ctx.moveTo(pts[0][0], -2)
        for (const [x, y] of pts) ctx.lineTo(x, y)
        ctx.lineTo(pts[pts.length - 1][0], H + 2)
        ctx.lineTo(W * 1.6, H + 2)
        ctx.lineTo(W * 1.6, -2)
        ctx.closePath()
      }
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.save()
      ctx.shadowColor = rgba('#000000', 0.38)
      ctx.shadowBlur = W * 0.025
      ctx.shadowOffsetX = -W * 0.006
      region(edge)
      ctx.fillStyle = '#f3efe6'
      ctx.fill()
      ctx.restore()
      region(core)
      ctx.clip()
      ctx.drawImage(tearBuf, 0, 0)
      ctx.restore()
    }

    /** 翻页的纸这一刻的左边沿在哪（屏幕 px），不在翻页就是 null。纸宽 1.18 个画面：切点那一刻正好整屏盖住 */
    function pageEdgeAt(shot, ltq, next, prev) {
      if (next && next.trans === 'page') {
        const outSec = Math.min(PAGE_SEC, shot.d * 0.5)
        const r = shot.d - ltq
        if (r < outSec) return lerp(W * 1.02, -0.09 * W, E.in(clamp01(1 - r / outSec)))
      }
      if (shot.trans === 'page' && prev && ltq < PAGE_SEC) return lerp(-0.09 * W, -1.32 * W, E.out(clamp01(ltq / PAGE_SEC)))
      return null
    }
    function drawPage(x0, shot) {
      const sw = 1.18 * W
      const L = tornEdge(x0, H, W * 0.016, H * 0.024, seed, 300 + shot.index)
      const R = tornEdge(x0 + sw, H, W * 0.016, H * 0.024, seed, 400 + shot.index)
      const sheetPath = () => {
        ctx.beginPath()
        L.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
        for (let i = R.length - 1; i >= 0; i -= 1) ctx.lineTo(R[i][0], R[i][1])
        ctx.closePath()
      }
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.save()
      ctx.shadowColor = rgba('#000000', 0.35)
      ctx.shadowBlur = W * 0.03
      sheetPath()
      const g = ctx.createLinearGradient(x0, 0, x0 + sw, 0)
      g.addColorStop(0, '#f6f2ea')
      g.addColorStop(1, '#e8e2d5')
      ctx.fillStyle = g
      ctx.fill()
      ctx.restore()
      // 纸上淡淡的横格（像从本子上撕下来的一页）
      sheetPath()
      ctx.clip()
      ctx.strokeStyle = rgba('#5a78a8', 0.13)
      ctx.lineWidth = Math.max(1, W * 0.0018)
      ctx.beginPath()
      for (let y = H * 0.08; y < H; y += H / 26) {
        ctx.moveTo(x0, y)
        ctx.lineTo(x0 + sw, y)
      }
      ctx.stroke()
      ctx.restore()
    }

    // ── 第五版：两镜合成的过渡 ──────────────────────────────────────

    /**
     * 这一刻在不在两镜合成的过渡里：在下一镜过渡的「出」那半（这一镜最后 out 秒）或这一镜的「进」那半（开头 in 秒）。
     * 返回 { kind, A 上一镜, B 下一镜, out, in, s 离切点几秒（出那半是负的）, aT / bT 两镜各画到第几秒, phase, uOut / uIn 两半各走了几成, u 整个走了几成, c0 切点在几成 }。
     * A 在「出」那半实时、在「进」那半停在最后一张；B 反过来。
     */
    function pairOf(shot, next, prev, lt, ltq) {
      const mk = (kind, A, B, ps, s, aT, bT, phase) => {
        const total = Math.max(1e-3, ps.out + ps.in)
        return {
          kind, A, B, out: ps.out, in: ps.in, s, aT, bT, phase,
          uOut: phase === 'out' ? clamp01((s + ps.out) / Math.max(1e-3, ps.out)) : 1,
          uIn: phase === 'in' ? clamp01(s / Math.max(1e-3, ps.in)) : 0,
          u: clamp01((s + ps.out) / total),
          c0: ps.out / total
        }
      }
      if (next && TRANS[next.trans] && TRANS[next.trans].pair) {
        const ps = pairSecs(next, shot)
        if (ps.out > 1e-3 && lt > shot.d - ps.out) return mk(next.trans, shot, next, ps, Math.min(0, ltq - shot.d), lt, 0, 'out')
      }
      if (TRANS[shot.trans] && TRANS[shot.trans].pair) {
        const ps = pairSecs(shot, prev)
        if (lt < ps.in) return mk(shot.trans, prev, shot, ps, ltq, prev ? prev.d : 0, lt, 'in')
      }
      return null
    }
    function withPre(pre, fn) {
      ctx.save()
      ctx.setTransform(pre[0], pre[1], pre[2], pre[3], pre[4], pre[5])
      try {
        fn()
      } finally {
        ctx.restore()
      }
    }
    const nextOf = (shot) => (shot ? sheet.shots[shot.index + 1] || null : null)
    const stepOf = (span) => 1 / animFps / Math.max(0.05, span)
    /** 元件在屏幕上的外框中心 / 大小 / 转角（这一镜第 lt 秒；grow / spin / rot 算上，待机小动作不算） */
    function itemScreen(shot, it, lt) {
      const l = clamp(lt, 0, shot.d)
      const q = koma > 0 ? Math.floor(l * koma + 1e-6) / koma : l
      const tf = layerTf(shot, q, rateNumOf(it, shot.board), nextOf(shot))
      const p = clamp01(q / Math.max(0.05, shot.d))
      const b = screenBoxOf(it, tf, p, W, H)
      return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, w: Math.max(1, b.x1 - b.x0), h: Math.max(1, b.y1 - b.y0), r: (Number(it.rot) || 0) + (Number(it.spin) || 0) * p + (tf.r || 0) }
    }
    /** 设备屏幕的「屏幕那一块」在屏幕上的中心 / 宽高 / 转角 */
    function innerScreen(shot, it, lt) {
      const l = clamp(lt, 0, shot.d)
      const q = koma > 0 ? Math.floor(l * koma + 1e-6) / koma : l
      const tf = layerTf(shot, q, rateNumOf(it, shot.board), nextOf(shot))
      const p = clamp01(q / Math.max(0.05, shot.d))
      const g = screenGeom(it, W, H)
      const ix = g.inner.x + g.inner.w / 2
      const iy = g.inner.y + g.inner.h / 2
      const px = W * (it.x === undefined ? 0.5 : Number(it.x))
      const py = H * (it.y === undefined ? 0.45 : Number(it.y))
      const gr = 1 + (Number(it.grow) || 0) * p
      const a = (((Number(it.rot) || 0) + (Number(it.spin) || 0) * p) * Math.PI) / 180
      const qx = px + gr * ((ix - px) * Math.cos(a) - (iy - py) * Math.sin(a))
      const qy = py + gr * ((ix - px) * Math.sin(a) + (iy - py) * Math.cos(a))
      const [sx, sy] = toScreen(tf, qx, qy, W, H)
      return { x: sx, y: sy, w: g.inner.w * gr * tf.s, h: g.inner.h * gr * tf.s, r: (Number(it.rot) || 0) + (Number(it.spin) || 0) * p + (tf.r || 0) }
    }
    /** 把一张缓冲按 m 画到画面上 */
    function blit(src, m, alpha) {
      ctx.save()
      ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5])
      if (alpha !== undefined) ctx.globalAlpha = alpha
      ctx.drawImage(src, 0, 0, W, H)
      ctx.restore()
    }
    const about = (s, rot) => matMap(W / 2, H / 2, W / 2, H / 2, s, rot || 0)
    /** 转了 deg 度的画面放大多少才盖得住画框 */
    const coverScale = (deg) => {
      const r = (Math.abs(deg) * Math.PI) / 180
      const c = Math.abs(Math.cos(r))
      const s = Math.abs(Math.sin(r))
      return Math.max((W * c + H * s) / W, (W * s + H * c) / H)
    }
    /** 光斑（虚焦 / 漏光那一下飘过去的几个圆） */
    function bokeh(f, n) {
      const peak = Math.exp(-(((f.u - f.c0) / 0.22) ** 2))
      if (peak < 0.02) return
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.globalCompositeOperation = 'screen'
      for (let i = 0; i < n; i += 1) {
        const k = f.B.index * 31 + i
        const x = W * rnd(seed, k, 81) + (f.u - 0.5) * SHORT * 0.1
        const y = H * rnd(seed, k, 82)
        const r = SHORT * (0.05 + 0.07 * rnd(seed, k, 83))
        const col = i % 3 === 0 ? look.accent : '#fff3d6'
        const g = ctx.createRadialGradient(x, y, r * 0.5, x, y, r)
        g.addColorStop(0, rgba(col, 0.2 * peak))
        g.addColorStop(0.85, rgba(col, 0.32 * peak))
        g.addColorStop(1, rgba(col, 0))
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(x, y, r, 0, TAU)
        ctx.fill()
      }
      ctx.restore()
    }
    /** 一张图虚 px、绕中心放大 s、亮度 bright 画上去 */
    function drawBlurred(src, px, s, bright) {
      ctx.save()
      const m = about(s)
      ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5])
      if (bright && Math.abs(bright - 1) > 0.01) ctx.filter = `brightness(${bright.toFixed(3)})`
      if (px > 0.6) ctx.drawImage(fastBlur(src, px), 0, 0, W, H)
      else ctx.drawImage(src, 0, 0, W, H)
      ctx.restore()
    }
    /** 碎裂的碎片：抖过的网格切三角，每对过渡一套 */
    const shardCache = new Map()
    function shardsOf(key) {
      if (shardCache.has(key)) return shardCache.get(key)
      const cols = W < H ? 5 : 8
      const rows = W < H ? 9 : 5
      const pts = []
      for (let j = 0; j <= rows; j += 1) {
        const row = []
        for (let i = 0; i <= cols; i += 1) {
          const jx = i === 0 || i === cols ? 0 : rsym(seed, key * 131 + j * 17 + i, 85) * 0.38
          const jy = j === 0 || j === rows ? 0 : rsym(seed, key * 131 + j * 17 + i, 86) * 0.38
          row.push([((i + jx) / cols) * W, ((j + jy) / rows) * H])
        }
        pts.push(row)
      }
      const out = []
      for (let j = 0; j < rows; j += 1) {
        for (let i = 0; i < cols; i += 1) {
          const a = pts[j][i]
          const b = pts[j][i + 1]
          const c = pts[j + 1][i + 1]
          const d = pts[j + 1][i]
          const tris = (i + j) % 2 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]
          for (const t of tris) {
            const cx = (t[0][0] + t[1][0] + t[2][0]) / 3
            const cy = (t[0][1] + t[1][1] + t[2][1]) / 3
            // 往外撑 1.5 像素：相邻两片的抗锯齿边叠在一起，没散开之前看不出缝
            const p = t.map(([x, y]) => {
              const L = Math.hypot(x - cx, y - cy) || 1
              return [x + ((x - cx) / L) * 1.5, y + ((y - cy) / L) * 1.5]
            })
            const n = out.length
            out.push({ p, cx, cy, r1: rnd(seed, key * 977 + n, 87), r2: rsym(seed, key * 977 + n, 88) })
          }
        }
      }
      shardCache.set(key, out)
      return out
    }
    /** 穿云的云团 */
    function cloudPuffs(D, idx) {
      if (D <= 0.01) return
      const n = 16
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      const far = Math.hypot(W, H) * 0.62
      for (let i = 0; i < n; i += 1) {
        const a = TAU * (i / n) + rsym(seed, idx * 53 + i, 89) * 0.3
        const near = SHORT * 0.2 * rnd(seed, idx * 53 + i, 90)
        const dist = lerp(far, near, D)
        const x = W / 2 + Math.cos(a) * dist
        const y = H / 2 + Math.sin(a) * dist * 1.05
        const r = Math.max(W, H) * (0.22 + 0.16 * rnd(seed, idx * 53 + i, 91)) * (0.6 + 0.7 * D)
        const g = ctx.createRadialGradient(x, y, 0, x, y, r)
        g.addColorStop(0, rgba('#ffffff', 0.95))
        g.addColorStop(0.55, rgba('#eef2f7', 0.75))
        g.addColorStop(1, rgba('#e6ebf2', 0))
        ctx.fillStyle = g
        ctx.fillRect(x - r, y - r, r * 2, r * 2)
      }
      const fill = clamp01((D - 0.72) / 0.28)
      if (fill > 0) {
        ctx.fillStyle = rgba('#f7f9fc', fill)
        ctx.fillRect(0, 0, W, H)
      }
      ctx.restore()
    }
    /** 卡片绕竖轴转 deg 度（透视：竖条一条条按远近缩放），翻转用 */
    function drawCard(src, deg) {
      const a = (deg * Math.PI) / 180
      const c = Math.cos(a)
      const s = Math.sin(a)
      if (Math.abs(c) < 0.01) return
      const F = Math.max(W, H) * 1.6
      const N = 40
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.filter = `brightness(${(1 - 0.5 * Math.abs(s)).toFixed(3)})`
      for (let i = 0; i < N; i += 1) {
        const x0 = (W * i) / N
        const x1 = (W * (i + 1)) / N
        const X0 = x0 - W / 2
        const X1 = x1 - W / 2
        const p0 = F / (F + X0 * s)
        const p1 = F / (F + X1 * s)
        const d0 = W / 2 + X0 * c * p0
        const d1 = W / 2 + X1 * c * p1
        const h = H * (p0 + p1) * 0.5
        ctx.drawImage(src, x0, 0, x1 - x0, H, Math.min(d0, d1), H / 2 - h / 2, Math.abs(d1 - d0) + 0.8, h)
      }
      ctx.restore()
    }

    /** 每种过渡怎么合成（f 见 pairOf）。画在画面上；运动模糊在这里做，颗粒 / 暗角留给 draw() */
    const XF = {
      /** 穿越：冲着上一镜的物件越推越快，下一镜先出现在物件的轮廓里，铺满后切；这一镜从 1.35 倍接着落下来 */
      through(f) {
        const it = f.B.zoomFrom
        const ZT = 6
        if (f.phase === 'out') {
          const k = E.in(f.uOut)
          const z = Math.exp(Math.log(ZT) * k)
          let sx = W / 2
          let sy = H / 2
          if (it && f.A) {
            const p = itemScreen(f.A, it, f.aT)
            sx = p.x
            sy = p.y
          }
          const pre = [z, 0, 0, z, lerp(sx, W / 2, k) - z * sx, lerp(sy, H / 2, k) - z * sy]
          const rec = new Map()
          withPre(pre, () => drawLive(f.A, f.aT, { noGuard: true, record: rec }))
          const bufB = renderShotTo(bufOf('B'), f.B, 0)
          const r = it ? rec.get(it.__key) : null
          const mask = bufOf('mask')
          const mx = mask.getContext('2d')
          mx.setTransform(1, 0, 0, 1, 0, 0)
          mx.globalAlpha = 1
          mx.globalCompositeOperation = 'source-over'
          mx.filter = 'none'
          mx.clearRect(0, 0, W, H)
          if (r) {
            mx.setTransform(r.m)
            COMPS[r.it.kind].draw(Object.assign({}, r.env, { ctx: mx }))
          } else {
            // 没有物件：画面正中开一扇窗，跟着推一起放大
            mx.setTransform(pre[0], 0, 0, pre[3], pre[4], pre[5])
            rr(mx, W * 0.3, H * 0.34, W * 0.4, H * 0.32, W * 0.03)
            mx.fillStyle = '#ffffff'
            mx.fill()
          }
          mx.setTransform(1, 0, 0, 1, 0, 0)
          mx.globalCompositeOperation = 'source-in'
          const bs = lerp(0.82, 1, k)
          mx.drawImage(bufB, (W / 2) * (1 - bs), (H / 2) * (1 - bs), W * bs, H * bs)
          mx.globalCompositeOperation = 'source-over'
          ctx.drawImage(mask, 0, 0)
          // 快到切点：整张下一镜盖上来（物件的轮廓不一定铺得满整个画面）
          const w = E.smooth((k - 0.7) / 0.3)
          if (w > 0) {
            ctx.globalAlpha = w
            ctx.drawImage(bufB, 0, 0)
            ctx.globalAlpha = 1
          }
          const z2 = Math.exp(Math.log(ZT) * E.in(clamp01(f.uOut + stepOf(f.out))))
          if (smearAmt > 0 && z2 > z * 1.003) camBlur(0, 0, (z2 / z - 1) * FOCUS.blur * 1.2)
          return
        }
        const z = lerp(1.35, 1, E.out(f.uIn))
        withPre(about(z), () => drawLive(f.B, f.bT, { noGuard: true }))
        const z2 = lerp(1.35, 1, E.out(clamp01(f.uIn + stepOf(f.in))))
        if (smearAmt > 0 && z > z2 * 1.002) camBlur(0, 0, (z / z2 - 1) * FOCUS.blur * 1.2)
      },

      /** 前景划过：上一镜的物件放大、虚焦、压暗，从镜头前横扫过去（借它的边当前景），切点藏在它最密的地方 */
      pass(f) {
        const dir = TRANS_DIRS.includes(f.B.dir) ? f.B.dir : 'left'
        const horiz = dir === 'left' || dir === 'right'
        const sg = dir === 'left' || dir === 'up' ? -1 : 1
        const it = f.B.zoomFrom
        const axis = horiz ? W : H
        // 背景：镜头在横移（这一镜往那边走，下一镜从另一边跟进来）
        const truck = f.phase === 'out' ? sg * E.in(f.uOut) * 0.22 * axis : -sg * (1 - E.out(f.uIn)) * 0.22 * axis
        const pre = horiz ? [1, 0, 0, 1, truck, 0] : [1, 0, 0, 1, 0, truck]
        if (f.phase === 'out') withPre(pre, () => drawLive(f.A, f.aT, { noGuard: true }))
        else withPre(pre, () => drawLive(f.B, f.bT, { noGuard: true }))
        /**
         * 前景：上一镜在那个物件周围的一整块（物件 + 它身后的底，裁成实心的一块）放大、虚焦、压暗。
         * 不只拿物件本身的剪影：物件转着、侧着、细长的时候剪影盖不住画面，切点会露出来（真机：立体转的硬币侧过去只剩一条缝）。
         */
        const fb = bufOf('fgItem')
        const rec = new Map()
        const aT = f.phase === 'out' ? f.aT : f.A ? f.A.d : 0
        if (!f.A) return
        renderShotTo(fb, f.A, aT, { record: rec, noGuard: true })
        const r = it ? rec.get(it.__key) : null
        let x0 = W * 0.2
        let y0 = H * 0.2
        let x1 = W * 0.8
        let y1 = H * 0.8
        if (r) {
          const m = r.m
          const bb = r.bb
          x0 = Infinity
          y0 = Infinity
          x1 = -Infinity
          y1 = -Infinity
          for (const [px, py] of [[bb.x - bb.w * 0.7, bb.y - bb.h * 0.7], [bb.x + bb.w * 0.7, bb.y - bb.h * 0.7], [bb.x - bb.w * 0.7, bb.y + bb.h * 0.7], [bb.x + bb.w * 0.7, bb.y + bb.h * 0.7]]) {
            const sx = m.a * px + m.c * py + m.e
            const sy = m.b * px + m.d * py + m.f
            x0 = Math.min(x0, sx)
            y0 = Math.min(y0, sy)
            x1 = Math.max(x1, sx)
            y1 = Math.max(y1, sy)
          }
        }
        // 至少一成画面那么大（太小的物件放大到盖满画面就只剩一团色块）
        const minW = W * 0.3
        const minH = H * 0.2
        if (x1 - x0 < minW) {
          const c = (x0 + x1) / 2
          x0 = c - minW / 2
          x1 = c + minW / 2
        }
        if (y1 - y0 < minH) {
          const c = (y0 + y1) / 2
          y0 = c - minH / 2
          y1 = c + minH / 2
        }
        x0 = clamp(Math.floor(x0), 0, W - 2)
        y0 = clamp(Math.floor(y0), 0, H - 2)
        x1 = clamp(Math.ceil(x1), x0 + 2, W)
        y1 = clamp(Math.ceil(y1), y0 + 2, H)
        const crop = bufSized('passCrop', x1 - x0, y1 - y0)
        const cc = crop.getContext('2d')
        cc.setTransform(1, 0, 0, 1, 0, 0)
        cc.clearRect(0, 0, crop.width, crop.height)
        cc.drawImage(fb, x0, y0, x1 - x0, y1 - y0, 0, 0, x1 - x0, y1 - y0)
        const cw = crop.width
        const ch = crop.height
        const sc = horiz ? Math.max((W * 1.7) / cw, (H * 1.25) / ch) : Math.max((W * 1.25) / cw, (H * 1.7) / ch)
        const fw = cw * sc
        const fh = ch * sc
        const travel = horiz ? (W + fw) / 2 : (H + fh) / 2
        const pos = f.phase === 'out' ? 1 - E.in(f.uOut) : -E.out(f.uIn)
        const at = -sg * pos * travel
        const xc = W / 2 + (horiz ? at : 0)
        const yc = H / 2 + (horiz ? 0 : at)
        const blurred = fastBlur(crop, (SHORT * 0.03) / sc)
        ctx.save()
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.filter = 'brightness(0.62) saturate(0.9)'
        ctx.drawImage(blurred, xc - fw / 2, yc - fh / 2, fw, fh)
        ctx.filter = 'none'
        // 前景的两条边压一道软影（离镜头近的东西边上是暗的），不然像一块平的贴图滑过去
        const edge = (horiz ? fw : fh) * 0.08
        for (const sgnE of [-1, 1]) {
          const ex = horiz ? xc + (sgnE * fw) / 2 : 0
          const ey = horiz ? 0 : yc + (sgnE * fh) / 2
          const g = horiz ? ctx.createLinearGradient(ex, 0, ex - sgnE * edge, 0) : ctx.createLinearGradient(0, ey, 0, ey - sgnE * edge)
          g.addColorStop(0, rgba('#000000', 0.45))
          g.addColorStop(1, rgba('#000000', 0))
          ctx.fillStyle = g
          if (horiz) ctx.fillRect(Math.min(ex, ex - sgnE * edge), 0, edge, H)
          else ctx.fillRect(0, Math.min(ey, ey - sgnE * edge), W, edge)
        }
        ctx.restore()
        // 拖影：前景走得最快，整屏沿运动方向糊一下
        const pos2 = f.phase === 'out' ? 1 - E.in(clamp01(f.uOut + stepOf(f.out))) : -E.out(clamp01(f.uIn + stepOf(f.in)))
        const vel = Math.abs(pos2 - pos) * travel * 0.25
        if (smearAmt > 0 && vel > 1.5) smear(horiz ? { x: 1, y: 0 } : { x: 0, y: 1 }, Math.min(axis * 0.06, vel * smearAmt))
      },

      /** 虚焦：上一镜失焦、放大、发亮，最虚的时候换成下一镜，再对上焦；中间飘过几个光斑 */
      defocus(f) {
        const R = SHORT * 0.045
        if (f.phase === 'out') {
          const e = E.in(f.uOut)
          drawBlurred(renderShotTo(bufOf('A'), f.A, f.aT), R * e, 1 + 0.07 * e, 1 + 0.12 * e)
        } else {
          const e = E.out(f.uIn)
          if (f.uIn < 0.3) drawBlurred(renderShotTo(bufOf('A'), f.A, f.aT), R, 1.07, 1.12)
          const bufB = renderShotTo(bufOf('B'), f.B, f.bT)
          ctx.globalAlpha = f.uIn < 0.3 ? E.smooth(f.uIn / 0.3) : 1
          drawBlurred(bufB, R * (1 - e), 1.07 - 0.07 * e, 1.12 - 0.12 * e)
          ctx.globalAlpha = 1
        }
        bokeh(f, 7)
      },

      /** 匹配剪（深度匹配）：下一镜的主体从上一镜主体的位置、大小、角度出发落到自己的位置；切点上两帧叠化 */
      match(f) {
        const a = f.B.zoomFrom
        const b = f.B.transTo
        if (!a || !b || !f.A) return XF.defocus(f)
        const aBox = itemScreen(f.A, a, f.A.d)
        const push = (e) => matMap(aBox.x, aBox.y, aBox.x, aBox.y, 1 + 0.12 * e, 0)
        if (f.phase === 'out') {
          withPre(push(E.in(f.uOut)), () => drawLive(f.A, f.aT, { noGuard: true }))
          return
        }
        const ease = FOCUS_EASES.snap.fn
        const mapAt = (u) => {
          const e = ease(u)
          const bBox = itemScreen(f.B, b, f.bT)
          const s0 = clamp(Math.sqrt((aBox.w * aBox.h * 1.12 * 1.12) / Math.max(1, bBox.w * bBox.h)), 0.25, 4)
          const s = Math.exp(Math.log(s0) * (1 - e))
          return { m: matMap(bBox.x, bBox.y, lerp(aBox.x, bBox.x, e), lerp(aBox.y, bBox.y, e), s, (aBox.r - bBox.r) * (1 - e)), s, x: lerp(aBox.x, bBox.x, e), y: lerp(aBox.y, bBox.y, e) }
        }
        const M = mapAt(f.uIn)
        withPre(M.m, () => drawLive(f.B, f.bT, { noGuard: true }))
        if (f.uIn < 0.16) blit(renderShotTo(bufOf('A'), f.A, f.A.d, { pre: push(1), noGuard: true }), [1, 0, 0, 1, 0, 0], 1 - E.smooth(f.uIn / 0.16))
        const M2 = mapAt(clamp01(f.uIn + stepOf(f.in)))
        if (smearAmt > 0) {
          const ds = M2.s / M.s - 1
          const dx = M2.x - M.x
          const dy = M2.y - M.y
          if (Math.hypot(dx, dy) * FOCUS.blur > 1.5 || Math.abs(ds) * FOCUS.blur > 0.003) camBlur(dx * FOCUS.blur, dy * FOCUS.blur, ds * FOCUS.blur)
        }
      },

      /** 画中画拉出：上一镜的最后一张就在这一镜的屏幕里，镜头从屏幕里面拉出来 */
      screen(f) {
        const sc = f.B.transTo
        if (!sc) return XF.cover(f)
        const mapAt = (u) => {
          const e = FOCUS_EASES.smooth.fn(u)
          const inner = innerScreen(f.B, sc, f.bT)
          const s0 = Math.max(W / inner.w, H / inner.h)
          const s = Math.exp(Math.log(s0) * (1 - e))
          return { m: matMap(inner.x, inner.y, lerp(W / 2, inner.x, e), lerp(H / 2, inner.y, e), s, -inner.r * (1 - e)), s }
        }
        const M = mapAt(f.uIn)
        withPre(M.m, () => drawLive(f.B, f.bT, { noGuard: true }))
        const M2 = mapAt(clamp01(f.uIn + stepOf(f.in)))
        if (smearAmt > 0 && Math.abs(M2.s / M.s - 1) * FOCUS.blur > 0.003) camBlur(0, 0, (M2.s / M.s - 1) * FOCUS.blur)
      },

      /** 切片：上一镜切成一条条，交错着抽走（竖条上下抽；dir 左右时横条左右抽） */
      slice(f) {
        withPre(about(lerp(1.06, 1, E.out(f.uIn))), () => drawLive(f.B, f.bT))
        const bufA = renderShotTo(bufOf('A'), f.A, f.aT)
        const dir = f.B.dir
        const rows = dir === 'left' || dir === 'right'
        const N = rows ? (W < H ? 9 : 6) : W < H ? 6 : 9
        ctx.save()
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        for (let i = 0; i < N; i += 1) {
          const order = dir === 'right' || dir === 'down' ? N - 1 - i : i
          const d = 0.32 * (order / Math.max(1, N - 1))
          const k = E.in(clamp01((f.uIn - d) / 0.62))
          if (k >= 1) continue
          const sgn = i % 2 ? 1 : -1
          ctx.save()
          ctx.beginPath()
          if (rows) {
            const y0 = (H * i) / N
            const off = sgn * k * W * 1.1
            ctx.rect(off, y0 - 0.5, W, H / N + 1)
            ctx.clip()
            ctx.drawImage(bufA, off, 0)
            ctx.fillStyle = rgba('#000000', 0.18 + 0.25 * k)
            ctx.fillRect(off, y0, W, Math.max(1, 2 * unit))
          } else {
            const x0 = (W * i) / N
            const off = sgn * k * H * 1.1
            ctx.rect(x0 - 0.5, off, W / N + 1, H)
            ctx.clip()
            ctx.drawImage(bufA, 0, off)
            ctx.fillStyle = rgba('#000000', 0.18 + 0.25 * k)
            ctx.fillRect(x0, off, Math.max(1, 2 * unit), H)
          }
          ctx.restore()
        }
        ctx.restore()
      },

      /** 碎裂：上一镜从主体那里碎成三角碎片，朝镜头飞散、带转、往下坠 */
      shatter(f) {
        withPre(about(lerp(1.05, 1, E.out(f.uIn))), () => drawLive(f.B, f.bT))
        const bufA = renderShotTo(bufOf('A'), f.A, f.aT)
        const it = f.B.zoomFrom
        const P = it && f.A ? itemScreen(f.A, it, f.A.d) : { x: W / 2, y: H * 0.45 }
        const shards = shardsOf(f.A ? f.A.index : 0)
        const diag = Math.hypot(W, H)
        ctx.save()
        for (const sd of shards) {
          let vx = sd.cx - P.x
          let vy = sd.cy - P.y
          const L = Math.hypot(vx, vy) || 1
          vx /= L
          vy /= L
          const k = clamp01((f.uIn - (L / diag) * 0.4) / 0.58)
          const e = E.in(k)
          const a = 1 - E.smooth((k - 0.55) / 0.45)
          if (a <= 0.01) continue
          const dist = e * Math.max(W, H) * (0.55 + 0.4 * sd.r1)
          const m = matMap(sd.cx, sd.cy, sd.cx + vx * dist, sd.cy + vy * dist + e * e * H * 0.25, 1 + 0.9 * e, sd.r2 * 260 * e)
          ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5])
          ctx.globalAlpha = a
          ctx.beginPath()
          ctx.moveTo(sd.p[0][0], sd.p[0][1])
          ctx.lineTo(sd.p[1][0], sd.p[1][1])
          ctx.lineTo(sd.p[2][0], sd.p[2][1])
          ctx.closePath()
          ctx.save()
          ctx.clip()
          ctx.drawImage(bufA, 0, 0)
          ctx.restore()
          if (k > 0) {
            ctx.strokeStyle = rgba('#ffffff', 0.35 * a)
            ctx.lineWidth = Math.max(1, 1.6 * unit)
            ctx.stroke()
          }
        }
        ctx.restore()
        if (f.uIn < 0.08) {
          ctx.fillStyle = rgba('#ffffff', 0.4 * (1 - f.uIn / 0.08))
          ctx.fillRect(0, 0, W, H)
        }
      },

      /**
       * 万物生长：有 Depth Anything V2 派生图时，照片按真实景物前后分块（近处先、天空最后）从底边升起；
       * 没有 / 读失败 / 视频底时保留确定性的矩形网格兜底。上一镜往后退、变暗。
       */
      grow(f) {
        blit(renderShotTo(bufOf('A'), f.A, f.aT), about(lerp(1, 0.95, E.out(f.uIn))))
        ctx.fillStyle = rgba('#000000', 0.45 * E.smooth(f.uIn))
        ctx.fillRect(0, 0, W, H)

        // 真实深度只切照片底，字 / 贴纸 / 图表仍是独立元件，按自己的入场画在景物上面。
        const prep = f.B.bg.kind === 'asset' ? depthFor(f.B, f.bT) : null
        if (prep) {
          const bg = renderShotTo(bufOf('growBg'), f.B, f.bT, { only: 'bg' })
          if (paintDepthGrow(bg, prep, f.uIn * f.in, f.in, f.B.bg)) {
            const items = renderShotTo(bufOf('growItems'), f.B, f.bT, { skipBg: true })
            ctx.drawImage(items, 0, 0)
            return
          }
        }

        // 网格兜底：没有本地深度模型 / 深度图失败 / 程序底 / 视频底照样有完整动画，不出空帧。
        const bufB = renderShotTo(bufOf('B'), f.B, f.bT)
        const cols = W < H ? 7 : 12
        const rows = Math.max(3, Math.round((cols * H) / W))
        const tgt = f.B.transTo
        const O = tgt ? itemScreen(f.B, tgt, f.bT) : { x: W / 2, y: H * 0.62 }
        const maxD = Math.hypot(Math.max(O.x, W - O.x), Math.max(O.y, H - O.y)) || 1
        const bw = W / cols
        const bh = H / rows
        for (let j = 0; j < rows; j += 1) {
          for (let i = 0; i < cols; i += 1) {
            const cx = (i + 0.5) * bw
            const cy = (j + 0.5) * bh
            const o = clamp01((Math.hypot(cx - O.x, cy - O.y) / maxD) * 0.88 + rnd(seed, f.B.index * 211 + j * cols + i, 92) * 0.12)
            const p = clamp01((f.uIn - o * 0.55) / 0.42)
            if (p <= 0) continue
            const e = E.back(p, 1.7)
            ctx.save()
            ctx.globalAlpha = clamp01(p * 4)
            ctx.translate(0, (1 - e) * H * 0.2)
            ctx.beginPath()
            ctx.rect(i * bw - 0.5, j * bh - 0.5, bw + 1, bh + 1)
            ctx.clip()
            ctx.drawImage(bufB, 0, 0)
            if (p < 1) {
              ctx.fillStyle = rgba('#000000', 0.35 * (1 - p))
              ctx.fillRect(i * bw, j * bh, bw, bh)
            }
            ctx.restore()
          }
        }
      },

      /** 盖上：下一镜像一张纸从下面（dir）盖上来，带投影；上一镜往后退、变暗 */
      cover(f) {
        const v = DIRS[f.B.dir] || DIRS.up
        const e = FOCUS_EASES.snap.fn(f.uIn)
        blit(renderShotTo(bufOf('A'), f.A, f.aT), about(lerp(1, 0.94, e)))
        ctx.fillStyle = rgba('#000000', 0.4 * e)
        ctx.fillRect(0, 0, W, H)
        const bufB = renderShotTo(bufOf('B'), f.B, f.bT)
        const off = 1 - e
        const rot = off * 3.5 * (rnd(seed, f.B.index, 93) > 0.5 ? 1 : -1)
        const m = matMap(W / 2, H / 2, W / 2 + v.x * off * W * 1.04, H / 2 + v.y * off * H * 1.04, 1, rot)
        ctx.save()
        ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5])
        ctx.shadowColor = rgba('#000000', 0.45)
        ctx.shadowBlur = SHORT * 0.05
        ctx.fillStyle = look.bg
        ctx.fillRect(0, 0, W, H)
        ctx.shadowColor = 'rgba(0,0,0,0)'
        ctx.shadowBlur = 0
        ctx.drawImage(bufB, 0, 0)
        ctx.restore()
      },

      /** 圆形展开：从下一镜的主体那里开一个圆，带一圈白边 */
      iris(f) {
        ctx.drawImage(renderShotTo(bufOf('A'), f.A, f.aT), 0, 0)
        const tgt = f.B.transTo
        const O = tgt ? itemScreen(f.B, tgt, f.bT) : { x: W / 2, y: H / 2 }
        const Rm = Math.hypot(Math.max(O.x, W - O.x), Math.max(O.y, H - O.y)) * 1.02
        const R = Math.max(1, FOCUS_EASES.snap.fn(f.uIn) * Rm)
        const bufB = renderShotTo(bufOf('B'), f.B, f.bT)
        ctx.save()
        ctx.beginPath()
        ctx.arc(O.x, O.y, R, 0, TAU)
        ctx.clip()
        ctx.drawImage(bufB, 0, 0)
        ctx.restore()
        ctx.save()
        ctx.strokeStyle = rgba('#ffffff', 0.9 * (1 - f.uIn))
        ctx.lineWidth = Math.max(2, 7 * unit)
        ctx.shadowColor = rgba('#000000', 0.4)
        ctx.shadowBlur = SHORT * 0.02
        ctx.beginPath()
        ctx.arc(O.x, O.y, R, 0, TAU)
        ctx.stroke()
        ctx.restore()
      },

      /** 旋转甩：上一镜加速转 90°，下一镜接着转回正，带旋转拖影（dir:"left" 反着转） */
      spin(f) {
        const sgn = f.B.dir === 'left' ? -1 : 1
        if (f.phase === 'out') {
          const e = E.in(f.uOut)
          const th = 90 * sgn * e
          withPre(about(coverScale(th) * (1 + 0.12 * e), th), () => drawLive(f.A, f.aT, { noGuard: true }))
          const e2 = E.in(clamp01(f.uOut + stepOf(f.out)))
          if (smearAmt > 0) camBlur(0, 0, 0, ((90 * sgn * (e2 - e) * Math.PI) / 180) * FOCUS.blur * 1.3)
          return
        }
        const e = E.out(f.uIn)
        const th = -90 * sgn * (1 - e)
        withPre(about(coverScale(th) * (1 + 0.12 * (1 - e)), th), () => drawLive(f.B, f.bT, { noGuard: true }))
        const e2 = E.out(clamp01(f.uIn + stepOf(f.in)))
        if (smearAmt > 0) camBlur(0, 0, 0, ((90 * sgn * (e2 - e) * Math.PI) / 180) * FOCUS.blur * 1.3)
      },

      /** 穿云：镜头往前冲，云团涌进来铺满画面，换镜以后往四周散开 */
      cloud(f) {
        if (f.phase === 'out') withPre(about(1 + 0.1 * E.in(f.uOut)), () => drawLive(f.A, f.aT))
        else withPre(about(1.1 - 0.1 * E.out(f.uIn)), () => drawLive(f.B, f.bT))
        // 云越涌越快、切点上铺满；换镜以后一下子散开（整屏发白只有切点前后几帧）
        cloudPuffs(f.phase === 'out' ? E.smooth(f.uOut) ** 1.4 : (1 - E.out(f.uIn)) ** 1.6, f.B.index)
      },

      /** 色块：配色档的几种颜色条错落着从一边划过来盖满，再从另一边划走 */
      blocks(f) {
        if (f.phase === 'out') drawLive(f.A, f.aT)
        else drawLive(f.B, f.bT)
        const cols = [look.accent, look.ink, look.paper, look.accent2 || mix(look.accent, look.ink, 0.5), look.accent]
        const N = 5
        const dir = TRANS_DIRS.includes(f.B.dir) ? f.B.dir : 'up'
        const vert = dir === 'up' || dir === 'down'
        ctx.save()
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        for (let i = 0; i < N; i += 1) {
          const o = (dir === 'down' || dir === 'right' ? N - 1 - i : i) * 0.09
          const lead = f.phase === 'out' ? E.out(clamp01(f.uOut * 1.4 - o)) : 1
          const trail = f.phase === 'out' ? 0 : E.in(clamp01(f.uIn * 1.4 - o))
          if (lead <= trail) continue
          ctx.fillStyle = cols[i % cols.length]
          if (vert) {
            const x0 = (W * i) / N
            if (dir === 'up') ctx.fillRect(x0 - 0.5, H * (1 - lead), W / N + 1, H * (lead - trail))
            else ctx.fillRect(x0 - 0.5, H * trail, W / N + 1, H * (lead - trail))
          } else {
            const y0 = (H * i) / N
            if (dir === 'left') ctx.fillRect(W * (1 - lead), y0 - 0.5, W * (lead - trail), H / N + 1)
            else ctx.fillRect(W * trail, y0 - 0.5, W * (lead - trail), H / N + 1)
          }
        }
        ctx.restore()
      },

      /** 故障：RGB 错位 + 横向撕裂 + 噪块，切点前后两镜一帧一帧交替闪 */
      glitch(f) {
        const fi = Math.floor((f.phase === 'out' ? f.A.t + f.aT : f.B.t + f.bT) * fps + 1e-6)
        const pattern = f.phase === 'out' ? [0, 0, 1, 0, 0, 1] : [1, 0, 1, 1, 1, 1]
        const showB = pattern[((fi % pattern.length) + pattern.length) % pattern.length] === 1
        const src = renderShotTo(bufOf('G'), showB ? f.B : f.A, showB ? (f.phase === 'out' ? 0 : f.bT) : f.phase === 'out' ? f.aT : f.A ? f.A.d : 0)
        const amt = Math.exp(-(((f.u - f.c0) / 0.3) ** 2))
        const d = Math.max(2, SHORT * 0.012 * amt)
        ctx.fillStyle = '#000000'
        ctx.fillRect(0, 0, W, H)
        const ch = bufOf('Gch')
        const cx = ch.getContext('2d')
        for (const [col, dx] of [['#ff0000', d], ['#00ff00', 0], ['#0000ff', -d]]) {
          cx.setTransform(1, 0, 0, 1, 0, 0)
          cx.globalAlpha = 1
          cx.globalCompositeOperation = 'source-over'
          cx.clearRect(0, 0, W, H)
          cx.drawImage(src, 0, 0)
          cx.globalCompositeOperation = 'multiply'
          cx.fillStyle = col
          cx.fillRect(0, 0, W, H)
          cx.globalCompositeOperation = 'source-over'
          ctx.save()
          ctx.globalCompositeOperation = 'lighter'
          ctx.drawImage(ch, dx, 0)
          ctx.restore()
        }
        for (let i = 0; i < 7; i += 1) {
          if (rnd(seed, fi * 13 + i, 94) > 0.55) continue
          const y = H * rnd(seed, fi * 13 + i, 95)
          const h = H * (0.015 + 0.06 * rnd(seed, fi * 13 + i, 96))
          ctx.drawImage(src, 0, y, W, h, rsym(seed, fi * 13 + i, 97) * W * 0.08 * amt, y, W, h)
        }
        for (let i = 0; i < 5; i += 1) {
          if (rnd(seed, fi * 7 + i, 98) > 0.5 * amt) continue
          ctx.fillStyle = rgba(i % 2 ? look.accent : '#ffffff', 0.5)
          ctx.fillRect(W * rnd(seed, fi * 7 + i, 99), H * rnd(seed, fi * 7 + i, 100), W * 0.2 * rnd(seed, fi * 7 + i, 101), H * 0.01)
        }
      },

      /** 漏光：暖色光斑从一边扫过去，最亮的那一帧切 */
      leak(f) {
        if (f.phase === 'out') drawLive(f.A, f.aT)
        else drawLive(f.B, f.bT)
        const I = Math.exp(-(((f.u - f.c0) / 0.28) ** 2))
        ctx.save()
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.globalCompositeOperation = 'screen'
        const spots = [['#ff7a1a', 0, 0.35], ['#ffcf5a', 0.3, 0.6], ['#ff3b3b', 0.6, 0.22]]
        spots.forEach(([col, ph, yy], i) => {
          const x = W * lerp(-0.3, 1.3, clamp01(f.u * 1.1 + ph * 0.2 - 0.1))
          const y = H * (yy + 0.15 * Math.sin(TAU * (f.u + ph)))
          const r = Math.max(W, H) * (0.45 + 0.2 * i)
          const g = ctx.createRadialGradient(x, y, 0, x, y, r)
          g.addColorStop(0, rgba(col, 0.95 * I))
          g.addColorStop(0.5, rgba(col, 0.45 * I))
          g.addColorStop(1, rgba(col, 0))
          ctx.fillStyle = g
          ctx.fillRect(0, 0, W, H)
        })
        const flash = Math.exp(-(((f.u - f.c0) / 0.07) ** 2))
        if (flash > 0.02) {
          ctx.globalCompositeOperation = 'source-over'
          ctx.fillStyle = rgba('#fff4e0', 0.85 * flash)
          ctx.fillRect(0, 0, W, H)
        }
        ctx.restore()
        bokeh(f, 4)
      },

      /** 翻转：整个画面像一张卡片绕竖轴翻过去，背面是下一镜（dir:"left" 往另一边翻） */
      flip(f) {
        // 最多翻到 76°（不翻到正侧面：90° 时卡片只剩一条线，切点那一帧会整屏发黑）；76° → -76° 那一下像翻得快的一帧
        const MAX = 76
        const sgn = f.B.dir === 'left' ? -1 : 1
        const out = f.phase === 'out'
        const src = out ? renderShotTo(bufOf('A'), f.A, f.aT) : renderShotTo(bufOf('B'), f.B, f.bT)
        const deg = out ? MAX * E.in(f.uOut) * sgn : -MAX * (1 - E.out(f.uIn)) * sgn
        ctx.save()
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.fillStyle = '#0b0b0d'
        ctx.fillRect(0, 0, W, H)
        // 卡片背后垫这一面自己糊开、压暗的一层：翻到侧面露出来的不是一片黑
        ctx.filter = 'brightness(0.42)'
        ctx.drawImage(fastBlur(src, 36), 0, 0, W, H)
        ctx.restore()
        drawCard(src, deg)
      },

      // ── 第六版：动态排版的形状过渡 ──

      /**
       * 收成圆点：上一镜缩进一个白边圆镜（圆心在 transFrom 那个物件上，不写在画面中间），圆镜越缩越小、里面的画面跟着缩，
       * 最后糊成一个强调色小点；切点之后小点挪到这一镜的主体（transTo）那里，长成圆形遮罩把这一镜整幕露出来。
       * 圆镜外面一直是这一镜的底 —— 参考片里清单缩成一个绿勾、绿勾变成心跳圈，圈缩回白点、白点长成下一幕。
       */
      dot(f) {
        const from = f.B.zoomFrom
        const P = from && f.A ? itemScreen(f.A, from, f.A.d) : { x: W / 2, y: H * 0.45 }
        const tgt = f.B.transTo
        const Q = tgt ? itemScreen(f.B, tgt, f.bT) : { x: W / 2, y: H * 0.45 }
        /**
         * 圆镜外面是上一镜的底（参考片：黑底上的心跳圈缩成一个白点，白点在黑底上长开，里面是下一幕的白影棚）。
         * 小点不写 transColor 时就是下一镜的底色 —— 小点本身就是「往下一幕开的一个洞」，长开时里面直接是下一幕、不再罩一层色；
         * 两镜底色差不多（黑接黑、白接白）洞看不出来，才用强调色的点，长开时那层色很快退掉。
         * （第一版外面一直是这一镜的底、点一律强调色：黑接白时圆镜外面先变白，强调色的大圆罩在下一幕上褪不干净，像一块绿色圆盘）
         */
        const aHex = f.A && f.A.bg ? bgHexAt(f.A.bg, look, P.y / H) : null
        const bHex = f.B.bg ? bgHexAt(f.B.bg, look, Q.y / H) : null
        const hole = !f.B.transColor && aHex && bHex && hexDist(aHex, bHex) >= 110
        const color = f.B.transColor ? colorOf(f.B.transColor, look, look.accent) : hole ? bHex : look.accent
        const outer = f.A || f.B
        ctx.drawImage(renderShotTo(bufOf('dotBg'), outer, f.A ? Math.min(f.A.d, Number.isFinite(f.aT) ? f.aT : f.A.d) : f.phase === 'out' ? 0 : f.bT, { only: 'bg' }), 0, 0)
        const far = (p) => Math.hypot(Math.max(p.x, W - p.x), Math.max(p.y, H - p.y))
        const dotR = SHORT * 0.022
        const rim = SHORT * 0.009
        ctx.save()
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        if (f.phase === 'out') {
          const e = E.smooth(f.uOut)
          const R = Math.max(dotR, lerp(far(P) * 1.02, dotR, e ** 0.75))
          const tint = clamp01((e - 0.72) / 0.28)
          const bufA = renderShotTo(bufOf('A'), f.A, f.aT)
          ctx.save()
          ctx.beginPath()
          ctx.arc(P.x, P.y, R, 0, TAU)
          ctx.clip()
          blit(bufA, matMap(P.x, P.y, P.x, P.y, lerp(1, 0.24, e), 0))
          if (tint > 0) {
            ctx.fillStyle = rgba(color, tint)
            ctx.fillRect(0, 0, W, H)
          }
          ctx.restore()
          if (R < far(P) * 0.98) {
            ctx.strokeStyle = rgba('#ffffff', 0.92 * (1 - tint))
            ctx.lineWidth = rim * lerp(1.7, 0.5, e)
            ctx.beginPath()
            ctx.arc(P.x, P.y, R, 0, TAU)
            ctx.stroke()
          }
          ctx.restore()
          return
        }
        // 进：前三成小点从 P 挪到 Q（带一下弹），后七成长开成圆形遮罩
        const mv = E.smooth(clamp01(f.uIn / 0.3))
        const C = { x: lerp(P.x, Q.x, mv), y: lerp(P.y, Q.y, mv) }
        const g = clamp01((f.uIn - 0.3) / 0.7)
        if (g <= 0) {
          const pulse = 1 + 0.25 * Math.sin(Math.PI * clamp01(f.uIn / 0.3))
          ctx.fillStyle = color
          ctx.beginPath()
          ctx.arc(C.x, C.y, dotR * pulse, 0, TAU)
          ctx.fill()
          ctx.restore()
          return
        }
        const eg = E.out(g)
        const R = lerp(dotR, far(C) * 1.02, eg)
        const bufB = renderShotTo(bufOf('B'), f.B, f.bT)
        ctx.save()
        ctx.beginPath()
        ctx.arc(C.x, C.y, R, 0, TAU)
        ctx.clip()
        blit(bufB, matMap(C.x, C.y, C.x, C.y, lerp(0.6, 1, eg), 0))
        // 洞（小点 = 下一幕的底色）长开时里面直接就是下一幕；强调色的点长开时那层色在前一成半里退掉
        const fade = hole ? 0 : 1 - clamp01(g / 0.15)
        if (fade > 0) {
          ctx.fillStyle = rgba(color, fade)
          ctx.fillRect(0, 0, W, H)
        }
        ctx.restore()
        if (eg < 0.98) {
          ctx.strokeStyle = rgba('#ffffff', 0.85 * (1 - eg))
          ctx.lineWidth = rim
          ctx.beginPath()
          ctx.arc(C.x, C.y, R, 0, TAU)
          ctx.stroke()
        }
        ctx.restore()
      },

      /**
       * 色块圆盖：一个强调色（transColor）大圆带一圈软边，从 dir 那一侧的画外长进来（up = 从下往上，默认），越长越快、盖满全屏；
       * 切点之后这块颜色淡掉露出下一镜 —— 下一镜是同色的影棚 / 纯色卡时，看着就是「绿色变成了下一幕的底」。
       */
      bloom(f) {
        const color = colorOf(f.B.transColor, look, look.accent)
        if (f.phase === 'out') {
          drawLive(f.A, f.aT)
          const dir = f.B.dir || 'up'
          // 圆心在画外、略偏一边（参考片里绿圆是斜着从右下 / 左下角长进来的，不是正中）
          const C =
            dir === 'down'
              ? { x: W * 0.42, y: -H * 0.32 }
              : dir === 'left'
                ? { x: W * 1.35, y: H * 0.58 }
                : dir === 'right'
                  ? { x: -W * 0.35, y: H * 0.42 }
                  : { x: W * 0.62, y: H * 1.3 }
          const corners = [[0, 0], [W, 0], [0, H], [W, H]].map(([cx, cy]) => Math.hypot(cx - C.x, cy - C.y))
          const nearest = Math.max(0, dir === 'down' ? -C.y : dir === 'left' ? C.x - W : dir === 'right' ? -C.x : C.y - H)
          const e = FOCUS_EASES.smooth.fn(f.uOut) ** 1.35
          const soft = SHORT * 0.04
          const R = lerp(nearest * 0.96, Math.max(...corners) + soft, e)
          ctx.save()
          ctx.setTransform(1, 0, 0, 1, 0, 0)
          const g = ctx.createRadialGradient(C.x, C.y, Math.max(0, R - soft), C.x, C.y, R)
          g.addColorStop(0, color)
          g.addColorStop(1, rgba(color, 0))
          ctx.fillStyle = g
          ctx.fillRect(0, 0, W, H)
          ctx.restore()
          return
        }
        drawLive(f.B, f.bT)
        const a = 1 - E.smooth(f.uIn)
        if (a > 0.003) {
          ctx.save()
          ctx.setTransform(1, 0, 0, 1, 0, 0)
          ctx.fillStyle = rgba(color, a)
          ctx.fillRect(0, 0, W, H)
          ctx.restore()
        }
      },

      /**
       * 卡片横滑：两镜都缩成一张圆角卡片，上一镜往 dir（默认 left）滑走、这一镜从另一边跟着滑进来，中间留一道缝露出配色档的底色；
       * 滑到位后卡片放大回整屏（「Adults don't exist」里访谈卡片一张推一张那样）。
       */
      slide(f) {
        const dir = f.B.dir || 'left'
        const v = dir === 'right' ? { x: 1, y: 0 } : dir === 'up' ? { x: 0, y: -1 } : dir === 'down' ? { x: 0, y: 1 } : { x: -1, y: 0 }
        ctx.save()
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.fillStyle = look.bg2 || '#d6d6d4'
        ctx.fillRect(0, 0, W, H)
        ctx.restore()
        const u = clamp01(f.u)
        const e = FOCUS_EASES.smooth.fn(u)
        const s = 1 - 0.14 * Math.sin(Math.PI * u)
        const gap = SHORT * 0.05
        const span = (v.x ? W : H) * s + gap
        const radius = SHORT * 0.045 * clamp01((1 - s) / 0.14)
        const card = (buf, dx, dy) => {
          const m = matMap(W / 2, H / 2, W / 2 + dx, H / 2 + dy, s, 0)
          ctx.save()
          ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5])
          ctx.save()
          ctx.shadowColor = rgba('#000000', 0.28 * clamp01((1 - s) / 0.14))
          ctx.shadowBlur = SHORT * 0.04
          ctx.shadowOffsetY = SHORT * 0.012
          ctx.fillStyle = look.paper || '#ffffff'
          rr(ctx, 0, 0, W, H, radius)
          ctx.fill()
          ctx.restore()
          rr(ctx, 0, 0, W, H, radius)
          ctx.clip()
          ctx.drawImage(buf, 0, 0)
          ctx.restore()
        }
        card(renderShotTo(bufOf('A'), f.A, f.aT), v.x * e * span, v.y * e * span)
        card(renderShotTo(bufOf('B'), f.B, f.bT), -v.x * (1 - e) * span, -v.y * (1 - e) * span)
      },

      /**
       * 液体灌满：一道液柱（transColor，默认第二强调色）从上沿倒下来，砸到底溅起水花，液面带两层波浪一路涨满全屏；
       * 切点之后液面从上往下退，露出这一镜（退下去的那条液面也带波浪）。
       */
      liquid(f) {
        const color = colorOf(f.B.transColor, look, look.accent2 || look.accent)
        const dark = mix(color, '#000000', 0.18)
        const amp = SHORT * 0.022
        const t = f.u * (f.out + f.in)
        const wave = (x, k) => amp * (Math.sin(x / (W * 0.16) + t * 7 + k) * 0.65 + Math.sin(x / (W * 0.07) - t * 11 + k * 2) * 0.35)
        const surface = (level, k, below) => {
          ctx.beginPath()
          const n = 36
          for (let i = 0; i <= n; i += 1) {
            const x = (W * i) / n
            const y = level + wave(x, k)
            if (i === 0) ctx.moveTo(x, y)
            else ctx.lineTo(x, y)
          }
          ctx.lineTo(W, below ? H + amp * 3 : -amp * 3)
          ctx.lineTo(0, below ? H + amp * 3 : -amp * 3)
          ctx.closePath()
        }
        ctx.save()
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        if (f.phase === 'out') {
          drawLive(f.A, f.aT)
          ctx.setTransform(1, 0, 0, 1, 0, 0)
          const u = f.uOut
          // 液柱：前两成从上沿落到底，之后一直在倒（越到后面越粗）
          const sx = W * 0.6
          const fall = E.in(clamp01(u / 0.22))
          const level = lerp(H + amp * 2, -amp * 4, E.smooth(clamp01((u - 0.16) / 0.84)) ** 0.9)
          const sw = SHORT * lerp(0.035, 0.08, u)
          ctx.fillStyle = color
          ctx.beginPath()
          ctx.moveTo(sx - sw * 0.35, -2)
          ctx.quadraticCurveTo(sx - sw * 0.6, H * 0.4 * fall, sx - sw / 2, Math.min(level, H) * fall + 2)
          ctx.lineTo(sx + sw / 2, Math.min(level, H) * fall + 2)
          ctx.quadraticCurveTo(sx + sw * 0.6, H * 0.4 * fall, sx + sw * 0.35, -2)
          ctx.closePath()
          ctx.fill()
          if (fall >= 1 && level > 0) {
            // 砸下去的地方溅起来的几滴
            for (let j = 0; j < 5; j += 1) {
              const ph = (t * 2.2 + j / 5) % 1
              const a = -Math.PI / 2 + (j - 2) * 0.45
              const dist = SHORT * 0.14 * ph
              ctx.globalAlpha = 1 - ph
              ctx.beginPath()
              ctx.arc(sx + Math.cos(a) * dist, level + Math.sin(a) * dist + ph * ph * SHORT * 0.12, SHORT * 0.012 * (1 - ph * 0.5), 0, TAU)
              ctx.fill()
            }
            ctx.globalAlpha = 1
          }
          ctx.fillStyle = dark
          surface(level + amp * 0.6, 1.7, true)
          ctx.fill()
          ctx.fillStyle = color
          surface(level, 0, true)
          ctx.fill()
          ctx.restore()
          return
        }
        drawLive(f.B, f.bT)
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        // 进：液面从上往下退，上面露出这一镜
        const level = lerp(-amp * 4, H + amp * 4, E.in(f.uIn) * 0.35 + E.smooth(f.uIn) * 0.65)
        ctx.fillStyle = color
        surface(level, 0, true)
        ctx.fill()
        ctx.restore()
      },

      // ── 第七版 ──

      /**
       * 鼓成球（营销心理学那条）：上一镜整个画面先鼓起来（桶形，网格变形那一路：极坐标网格、越靠中间放得越大），
       * 收进一个带白边发光的圆球；切点之后球一路缩到这一镜 transTo 那个元件那里（眼球 / 硬币 / 地球），这一镜从黑里亮起来。
       */
      sphere(f) {
        const tgt = f.B.transTo
        const Q = tgt ? itemScreen(f.B, tgt, f.bT) : { x: W / 2, y: H * 0.45 }
        const diag = Math.hypot(W, H) / 2
        const ball = (src, cx, cy, R, amt, alpha) => {
          if (R < 1) return
          ctx.save()
          ctx.globalAlpha = alpha
          ctx.beginPath()
          ctx.arc(cx, cy, R, 0, TAU)
          ctx.clip()
          ctx.fillStyle = '#000000'
          ctx.fillRect(cx - R, cy - R, R * 2, R * 2)
          // 极坐标网格：目标半径 R·u 处取源图半径 diag·u^(1+amt) —— 中间放大、四周挤进去（鱼眼）
          const nr = 10
          const ns = 36
          const pt = (j, i) => {
            const u = j / nr
            const a = (i / ns) * TAU
            const rs = diag * Math.pow(u, 1 + amt * 0.9)
            return { d: [cx + Math.cos(a) * R * u, cy + Math.sin(a) * R * u], s: [W / 2 + Math.cos(a) * rs, H / 2 + Math.sin(a) * rs] }
          }
          const P = []
          for (let j = 0; j <= nr; j += 1) for (let i = 0; i <= ns; i += 1) P.push(pt(j, i))
          const at = (j, i) => P[j * (ns + 1) + i]
          // 借 drawMesh 的三角贴图：每个格子一张单独的映射
          for (let j = 0; j < nr; j += 1) {
            for (let i = 0; i < ns; i += 1) {
              const p00 = at(j, i)
              const p10 = at(j, i + 1)
              const p01 = at(j + 1, i)
              const p11 = at(j + 1, i + 1)
              meshTri(src, p00, p11, p01)
              meshTri(src, p00, p10, p11)
            }
          }
          // 球面明暗：边上压暗 + 左上一块高光
          const sg = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R)
          sg.addColorStop(0, 'rgba(255,255,255,0.28)')
          sg.addColorStop(0.55, 'rgba(255,255,255,0)')
          sg.addColorStop(1, 'rgba(0,0,0,0.45)')
          ctx.fillStyle = sg
          ctx.fillRect(cx - R, cy - R, R * 2, R * 2)
          ctx.restore()
          ctx.save()
          ctx.globalAlpha = alpha
          ctx.strokeStyle = 'rgba(255,255,255,0.92)'
          ctx.lineWidth = Math.max(1.5, R * 0.025)
          ctx.shadowColor = 'rgba(160,210,255,0.9)'
          ctx.shadowBlur = R * 0.12
          ctx.beginPath()
          ctx.arc(cx, cy, R, 0, TAU)
          ctx.stroke()
          ctx.restore()
        }
        ctx.fillStyle = '#000000'
        ctx.fillRect(0, 0, W, H)
        if (f.phase === 'out') {
          const k = E.in(f.uOut)
          const bufA = renderShotTo(bufOf('A'), f.A, f.aT)
          ball(bufA, lerp(W / 2, Q.x, k * 0.5), lerp(H / 2, Q.y, k * 0.5), lerp(diag * 1.05, SHORT * 0.36, k), k, 1)
          return
        }
        const k = E.out(f.uIn)
        ctx.save()
        ctx.globalAlpha = E.smooth(clamp01(f.uIn * 1.3))
        ctx.drawImage(renderShotTo(bufOf('B'), f.B, f.bT), 0, 0)
        ctx.restore()
        const bufA = renderShotTo(bufOf('A'), f.A, f.A ? f.A.d : 0)
        ball(bufA, lerp(lerp(W / 2, Q.x, 0.5), Q.x, k), lerp(lerp(H / 2, Q.y, 0.5), Q.y, k), lerp(SHORT * 0.36, SHORT * 0.035, k), 1, 1 - E.smooth(clamp01((f.uIn - 0.65) / 0.35)))
      },

      /** 卷帘门（车库那条）：金属卷帘从上面放下来盖住上一镜，切点之后卷上去露出这一镜，下沿一道深色横杆 */
      shutter(f) {
        const bottom = f.phase === 'out' ? H * E.in(f.uOut) * 1.04 : H * (1 - E.out(f.uIn)) * 1.04
        ctx.drawImage(f.phase === 'out' ? renderShotTo(bufOf('A'), f.A, f.aT) : renderShotTo(bufOf('B'), f.B, f.bT), 0, 0)
        if (bottom <= 0) return
        const slat = Math.max(6, SHORT * 0.045)
        const base = colorOf(f.B.transColor, look, '#9aa0a6')
        ctx.save()
        ctx.beginPath()
        ctx.rect(0, 0, W, bottom)
        ctx.clip()
        // 每一片：上亮下暗的金属条，片与片之间一道暗缝；整块从下沿往上收（卷起来）
        for (let y = bottom - slat; y > -slat; y -= slat) {
          const g = ctx.createLinearGradient(0, y, 0, y + slat)
          g.addColorStop(0, mix(base, '#ffffff', 0.35))
          g.addColorStop(0.55, base)
          g.addColorStop(1, mix(base, '#000000', 0.45))
          ctx.fillStyle = g
          ctx.fillRect(0, y, W, slat)
        }
        ctx.restore()
        ctx.save()
        ctx.fillStyle = '#26282b'
        ctx.fillRect(0, bottom - slat * 0.55, W, slat * 0.55)
        ctx.fillStyle = rgba('#000000', 0.35)
        ctx.fillRect(0, bottom, W, slat * 0.4)
        ctx.restore()
      },

      /** 舞台幕布（高跟鞋那条）：两片红丝绒从两边合上（褶子是竖的明暗），切点之后拉开，拉开时内侧边收成弧（布被收起来），缝里一团光 */
      curtain(f) {
        const close = f.phase === 'out' ? E.in(f.uOut) : 1 - E.out(f.uIn)
        ctx.drawImage(f.phase === 'out' ? renderShotTo(bufOf('A'), f.A, f.aT) : renderShotTo(bufOf('B'), f.B, f.bT), 0, 0)
        if (f.phase === 'in' && close < 0.9) {
          ctx.save()
          ctx.globalCompositeOperation = 'screen'
          const rg = ctx.createRadialGradient(W / 2, H * 0.4, 0, W / 2, H * 0.4, W * 0.6)
          rg.addColorStop(0, rgba('#fff2d6', 0.55 * close))
          rg.addColorStop(1, 'rgba(0,0,0,0)')
          ctx.fillStyle = rg
          ctx.fillRect(0, 0, W, H)
          ctx.restore()
        }
        const base = colorOf(f.B.transColor, look, '#8b0d17')
        const half = (W / 2) * close * 1.03
        const gather = f.phase === 'in' ? (1 - close) * W * 0.12 : 0
        for (const side of [-1, 1]) {
          if (half < 1) break
          ctx.save()
          ctx.beginPath()
          const edge = side < 0 ? half : W - half
          const outer = side < 0 ? 0 : W
          ctx.moveTo(outer, 0)
          ctx.lineTo(edge, 0)
          // 内侧边：拉开时中间往外收成弧
          ctx.quadraticCurveTo(edge - side * gather * 2, H * 0.55, edge - side * gather * 0.4, H)
          ctx.lineTo(outer, H)
          ctx.closePath()
          ctx.clip()
          const x0 = side < 0 ? 0 : W - half - gather * 2
          const fold = Math.max(10, W * 0.06)
          for (let x = x0; x < x0 + half + gather * 2 + fold; x += fold) {
            const g = ctx.createLinearGradient(x, 0, x + fold, 0)
            g.addColorStop(0, mix(base, '#000000', 0.45))
            g.addColorStop(0.5, mix(base, '#ffffff', 0.18))
            g.addColorStop(1, mix(base, '#000000', 0.45))
            ctx.fillStyle = g
            ctx.fillRect(x, 0, fold + 1, H)
          }
          const vg = ctx.createLinearGradient(0, 0, 0, H)
          vg.addColorStop(0, 'rgba(0,0,0,0.35)')
          vg.addColorStop(0.3, 'rgba(0,0,0,0)')
          vg.addColorStop(1, 'rgba(0,0,0,0.3)')
          ctx.fillStyle = vg
          ctx.fillRect(0, 0, W, H)
          ctx.restore()
        }
      }
    }
    /** 三点贴一张图：dest / src 各三个点（球面那种每个格子一张映射用） */
    function meshTri(img, a, b, c) {
      const [x0, y0] = a.d
      const [x1, y1] = b.d
      const [x2, y2] = c.d
      const [u0, v0] = a.s
      const [u1, v1] = b.s
      const [u2, v2] = c.s
      const den = u0 * (v2 - v1) - u1 * v2 + u2 * v1 + (u1 - u2) * v0
      if (Math.abs(den) < 1e-9) return
      const t11 = -(v0 * (x2 - x1) - v1 * x2 + v2 * x1 + (v1 - v2) * x0) / den
      const t12 = (v1 * y2 + v0 * (y1 - y2) - v2 * y1 + (v2 - v1) * y0) / den
      const t21 = (u0 * (x2 - x1) - u1 * x2 + u2 * x1 + (u1 - u2) * x0) / den
      const t22 = -(u1 * y2 + u0 * (y1 - y2) - u2 * y1 + (u2 - u1) * y0) / den
      const dx = (u0 * (v2 * x1 - v1 * x2) + v0 * (u1 * x2 - u2 * x1) + (u2 * v1 - u1 * v2) * x0) / den
      const dy = (u0 * (v2 * y1 - v1 * y2) + v0 * (u1 * y2 - u2 * y1) + (u2 * v1 - u1 * v2) * y0) / den
      const mx = (x0 + x1 + x2) / 3
      const my = (y0 + y1 + y2) / 3
      const ex = (x, y) => {
        const L = Math.hypot(x - mx, y - my) || 1
        return [x + ((x - mx) / L) * 0.7, y + ((y - my) / L) * 0.7]
      }
      ctx.save()
      ctx.beginPath()
      const A = ex(x0, y0)
      const B = ex(x1, y1)
      const C = ex(x2, y2)
      ctx.moveTo(A[0], A[1])
      ctx.lineTo(B[0], B[1])
      ctx.lineTo(C[0], C[1])
      ctx.closePath()
      ctx.clip()
      ctx.transform(t11, t12, t21, t22, dx, dy)
      ctx.drawImage(img, 0, 0)
      ctx.restore()
    }
    function pairFrame(f) {
      ctx.fillStyle = look.bg
      ctx.fillRect(0, 0, W, H)
      const fn = XF[f.kind]
      if (fn) fn(f)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
      ctx.filter = 'none'
    }

    function draw(t) {
      // 视频元素换镜 / 释放（运行时里 MG.onFrame 已经做过，这里再做一次是给直接调 draw 的场合；同一时刻做两遍结果一样）
      syncClipSlots(t)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
      ctx.filter = 'none'
      ctx.clearRect(0, 0, W, H)
      if (!sheet.shots.length) {
        ctx.fillStyle = look.bg
        ctx.fillRect(0, 0, W, H)
        return
      }
      // 选镜头用真实时间（切点卡在真实帧上），镜头里的动画用一拍二取整后的时间
      const tt = clamp(t, 0, Math.max(0, sheet.total - 1e-4))
      const shot = shotAt(tt)
      const next = sheet.shots[shot.index + 1] || null
      const lt = clamp(tt - shot.t, 0, shot.d)
      const ltq = koma > 0 ? Math.floor(lt * koma + 1e-6) / koma : lt
      const prev = sheet.shots[shot.index - 1] || null
      // 第五版：两镜合成的过渡（前后两镜同时画）；不在过渡里照老路子画这一镜
      const pf = pairOf(shot, next, prev, lt, ltq)
      if (pf) pairFrame(pf)
      else drawSingle(shot, next, prev, lt, ltq)
      finishFrame(tt)
    }

    /** 不在两镜合成的过渡里：画这一镜（甩镜 / 推镜 / 推进物件 / 撕纸 / 翻页照老口径） */
    function drawSingle(shot, next, prev, lt, ltq) {
      // 推进物件（出）：整帧先套一层冲着物件放大的变换（这时候不兜安全区：它就是要放大到出画）
      const zo = next && next.trans === 'zoomin' ? zoomOutOf(shot, ltq, next) : null
      if (zo) ctx.setTransform(zo.s, 0, 0, zo.s, zo.e, zo.f)
      const wh = drawShot(shot, lt, ltq, next, { noGuard: !!zo })
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      // 第七版：负片闪 / 老电视切台 / 开灯 —— 按真实帧数（不按一拍二取整），盖在这一镜开头几帧上
      if (shot.index > 0 || shot.trans === 'lights') singleTransOver(shot, lt)
      // 撕纸 / 翻页：盖在这一镜上面
      if (shot.trans === 'tear' && prev && ltq < TEAR_SEC) tearOver(prev, shot, ltq)
      const pageX = pageEdgeAt(shot, ltq, next, prev)
      if (pageX !== null) drawPage(pageX, shot)

      // ④ 甩镜拖影：这一张画面期间走了多远，就沿运动方向拖多长（上限画面的 30%）
      if (zo && smearAmt > 0) {
        // 推进物件：越推越快的放射状运动模糊
        const z2 = zoomOutOf(shot, Math.min(shot.d, ltq + 1 / animFps), next)
        if (z2 && z2.s > zo.s * 1.003) camBlur(0, 0, (z2.s / zo.s - 1) * FOCUS.blur)
      } else if (wh && wh.vel > 0 && smearAmt > 0) {
        const axis = wh.u.y !== 0 ? H : W
        smear(wh.u, Math.min(axis * 0.3, wh.vel * axis * smearAmt))
      } else if (wh && smearAmt > 0) {
        /**
         * 镜头运动模糊：聚焦跟拍和推镜穿越按「这一张到下一张镜头走了多远」糊一下。
         * 老的匀速小运动一张只走零点几个像素，糊了也看不出来，不做。
         */
        const pushing = shot.trans === 'push' || shot.trans === 'zoomin' || (next && next.trans === 'push')
        const shutter = shot.focus ? shot.focus.blur : pushing ? FOCUS.blur : 0
        if (shutter > 0) {
          const a = layerTf(shot, ltq, 1, next)
          const b = layerTf(shot, Math.min(shot.d, ltq + 1 / animFps), 1, next)
          const mv = motionOf(a, b)
          if (Math.hypot(mv.dx, mv.dy) * shutter > 1.5 || Math.abs(mv.ds) * shutter > 0.003) {
            camBlur(mv.dx * shutter, mv.dy * shutter, mv.ds * shutter)
          }
        }
      }
    }

    function singleTransOver(shot, lt) {
      const fi = lt * fps
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      if (shot.trans === 'negative' && fi < 2) {
        // 去色 + 反相 + 提亮：白底上的灰色负片（参考片切点上那一帧）
        ctx.globalCompositeOperation = 'saturation'
        ctx.fillStyle = '#808080'
        ctx.fillRect(0, 0, W, H)
        ctx.globalCompositeOperation = 'difference'
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, W, H)
        ctx.globalCompositeOperation = 'screen'
        ctx.fillStyle = rgba('#ffffff', 0.25)
        ctx.fillRect(0, 0, W, H)
      } else if (shot.trans === 'tv' && fi < 3) {
        const f = Math.floor(fi)
        if (f === 0) {
          ctx.globalCompositeOperation = 'screen'
          ctx.fillStyle = rgba('#fff3c8', 0.72)
          ctx.fillRect(0, 0, W, H)
        } else if (f === 1) {
          // 雪花 + 横扫描线（每帧同一张：种子按镜头）
          ctx.fillStyle = '#5c5c5c'
          ctx.fillRect(0, 0, W, H)
          const cell = Math.max(2, Math.round(SHORT / 220))
          for (let y = 0; y < H; y += cell) {
            for (let x = 0; x < W; x += cell * 3) {
              const v = Math.floor(rnd(seed, shot.index * 7919 + y * 977 + x, 201) * 200)
              ctx.fillStyle = `rgb(${v},${v},${v})`
              ctx.fillRect(x, y, cell * 3, cell)
            }
          }
          ctx.fillStyle = rgba('#000000', 0.35)
          for (let y = 0; y < H; y += cell * 4) ctx.fillRect(0, y, W, cell)
        } else {
          ctx.fillStyle = '#050505'
          ctx.fillRect(0, 0, W, H)
          ctx.fillStyle = '#f4f4f4'
          ctx.fillRect(W * 0.2, H * 0.4, W * 0.6, H * 0.2)
        }
      } else if (shot.trans === 'lights' && lt < 0.34) {
        // 黑底开灯：中间先亮、四周慢一点（径向），约 8 帧亮全
        const k = E.smooth(lt / 0.34)
        const rg = ctx.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H * 0.45, Math.hypot(W, H) * 0.62)
        rg.addColorStop(0, rgba('#000000', clamp01(1 - k * 1.5)))
        rg.addColorStop(1, rgba('#000000', clamp01(1 - k * 0.95)))
        ctx.fillStyle = rg
        ctx.fillRect(0, 0, W, H)
      }
      ctx.restore()
    }

    /**
     * 第七版：整屏覆盖层（overlay）—— 参考片里最后一层的质感，固定在屏幕上、不跟镜头走：
     * gobo 窗格 / 百叶窗光影斜着压在墙上、一直慢慢走（Michelin / 营销心理学那条）；
     * halftone 整屏细网点（汽车史 / 世界杯 / NVIDIA）；lines 细竖条纹 / 扫描线（Chanel）；aberration 常驻红青色差（Supreme，只在细线小字上看得见）。
     */
    const OV = P.overlay && typeof P.overlay === 'object' ? P.overlay : {}
    const ovPatterns = {}
    function ovPattern(kind) {
      if (ovPatterns[kind] !== undefined) return ovPatterns[kind]
      let pat = null
      try {
        const c = document.createElement('canvas')
        if (kind === 'halftone') {
          const cell = Math.max(3, (Number(OV.cell) > 0 ? Number(OV.cell) : 6) * unit)
          c.width = c.height = Math.round(cell * 2)
          const x = c.getContext('2d')
          x.fillStyle = '#000000'
          for (const [px, py] of [[cell / 2, cell / 2], [cell * 1.5, cell * 1.5]]) {
            x.beginPath()
            x.arc(px, py, cell * 0.36, 0, TAU)
            x.fill()
          }
        } else {
          const p = Math.max(2, Math.round(4 * unit))
          const vert = OV.lines !== 'h'
          c.width = vert ? p : 2
          c.height = vert ? 2 : p
          const x = c.getContext('2d')
          x.fillStyle = '#000000'
          if (vert) x.fillRect(0, 0, Math.max(1, p / 2), 2)
          else x.fillRect(0, 0, 2, Math.max(1, p / 2))
        }
        pat = ctx.createPattern(c, 'repeat')
      } catch (err) {
        pat = null
      }
      ovPatterns[kind] = pat
      return pat
    }
    function overlayFrame(t) {
      if (!OV || !Object.keys(OV).length) return
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      if (OV.gobo) {
        const g0 = OV.gobo === true ? {} : OV.gobo
        const ang = ((Number.isFinite(Number(g0.angle)) ? Number(g0.angle) : -28) * Math.PI) / 180
        const n = clamp(Math.round(Number(g0.count) > 0 ? Number(g0.count) : 4), 1, 10)
        const str = clamp(Number(g0.strength) > 0 ? Number(g0.strength) : 0.3, 0.02, 0.9)
        const drift = Number.isFinite(Number(g0.drift)) ? Number(g0.drift) : 0.025
        const L = Math.hypot(W, H)
        ctx.translate(W / 2, H / 2)
        ctx.rotate(ang)
        const span = L * 1.6
        const band = span / n
        for (let i = 0; i < n; i += 1) {
          const pos = ((((i / n + t * drift) % 1) + 1) % 1) * span - span / 2
          // 亮带（soft-light 提亮）+ 两边各一道暗带（multiply 压暗）—— 光从窗格里穿过来
          const g = ctx.createLinearGradient(pos - band * 0.5, 0, pos + band * 0.5, 0)
          g.addColorStop(0, 'rgba(0,0,0,0)')
          g.addColorStop(0.3, `rgba(0,0,0,${(str * 0.9).toFixed(3)})`)
          g.addColorStop(0.5, 'rgba(0,0,0,0)')
          g.addColorStop(0.7, `rgba(0,0,0,${(str * 0.9).toFixed(3)})`)
          g.addColorStop(1, 'rgba(0,0,0,0)')
          ctx.globalCompositeOperation = 'multiply'
          ctx.fillStyle = g
          ctx.fillRect(pos - band * 0.5, -L, band, L * 2)
          const lg = ctx.createLinearGradient(pos - band * 0.18, 0, pos + band * 0.18, 0)
          lg.addColorStop(0, 'rgba(255,255,255,0)')
          lg.addColorStop(0.5, `rgba(255,248,232,${(str * 1.2).toFixed(3)})`)
          lg.addColorStop(1, 'rgba(255,255,255,0)')
          ctx.globalCompositeOperation = 'soft-light'
          ctx.fillStyle = lg
          ctx.fillRect(pos - band * 0.18, -L, band * 0.36, L * 2)
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0)
      }
      if (Number(OV.aberration) > 0) {
        // 红往左、蓝往右各挪一点：拷一份整帧，按通道相乘再相加（lighter）
        const d = clamp(Number(OV.aberration), 0.2, 12) * unit
        const src = bufOf('ovSrc')
        const sx = src.getContext('2d')
        sx.setTransform(1, 0, 0, 1, 0, 0)
        sx.globalCompositeOperation = 'copy'
        sx.drawImage(ctx.canvas, 0, 0)
        const chan = bufOf('ovChan')
        const cx = chan.getContext('2d')
        ctx.globalCompositeOperation = 'copy'
        ctx.fillStyle = '#000000'
        ctx.fillRect(0, 0, W, H)
        for (const [col, dx] of [['#ff0000', -d], ['#00ff00', 0], ['#0000ff', d]]) {
          cx.setTransform(1, 0, 0, 1, 0, 0)
          cx.globalCompositeOperation = 'copy'
          cx.drawImage(src, 0, 0)
          cx.globalCompositeOperation = 'multiply'
          cx.fillStyle = col
          cx.fillRect(0, 0, W, H)
          ctx.globalCompositeOperation = 'lighter'
          ctx.drawImage(chan, dx, 0)
        }
      }
      if (Number(OV.halftone) > 0) {
        const pat = ovPattern('halftone')
        if (pat) {
          ctx.globalCompositeOperation = 'soft-light'
          ctx.globalAlpha = clamp(Number(OV.halftone), 0, 1)
          ctx.fillStyle = pat
          ctx.fillRect(0, 0, W, H)
          ctx.globalAlpha = 1
        }
      }
      if (OV.lines) {
        const pat = ovPattern('lines')
        if (pat) {
          ctx.globalCompositeOperation = 'overlay'
          ctx.globalAlpha = clamp(Number(OV.lineAlpha) > 0 ? Number(OV.lineAlpha) : 0.12, 0, 1)
          ctx.fillStyle = pat
          ctx.fillRect(0, 0, W, H)
          ctx.globalAlpha = 1
        }
      }
      ctx.restore()
    }

    function finishFrame(t) {
      overlayFrame(Number(t) || 0)
      // ⑤ 整屏质感：颗粒 + 暗角。**不跟镜头走** —— 它们是「镜头镀膜」，跟着推会像贴在画面上的脏东西
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.globalAlpha = 1
      const g = grain()
      if (g) {
        ctx.save()
        ctx.globalAlpha = grainAmount
        ctx.globalCompositeOperation = 'overlay'
        const step = 256
        for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) ctx.drawImage(g, x, y)
        ctx.restore()
      }
      const vig = P.vignette === undefined ? (look.vignette === undefined ? 0.45 : look.vignette) : Number(P.vignette) || 0
      if (vig > 0.004) {
        const rg = ctx.createRadialGradient(W * 0.5, H * 0.45, Math.min(W, H) * 0.28, W * 0.5, H * 0.45, Math.max(W, H) * 0.78)
        rg.addColorStop(0, rgba('#000000', 0))
        rg.addColorStop(1, rgba('#000000', vig))
        ctx.fillStyle = rg
        ctx.fillRect(0, 0, W, H)
      }
    }

    // 把排好的镜头表交回宿主（MgSceneInfo.extra），工具层拿它报「每镜用了什么」；
    // sampleTimes 是每镜停稳的那一刻，抽帧带 autoTimes 时渲染进程按它截
    /**
     * 自动音效：按入场 / 出场 / 过渡排好（sfxPlan），挂载时就登记 —— 分段渲染时 onRender 回调里登记的音效点会丢。
     * 页面里不发声，渲染完由程序按这些点合成进视频（和别的 MG 场景同一条路）。P.sfx:false 关掉。
     */
    const cues = sfxPlan(sheet, { sfx: P.sfx, sfxGain: P.sfxGain })
    if (cues.length && window.MG && typeof MG.sfx === 'function') {
      const end = Number(cfg.duration) > 0 ? Number(cfg.duration) : sheet.total
      for (const c of cues) if (c.at <= end + 1e-6) MG.sfx(c.id, { at: c.at, gain: c.gain, pan: c.pan, ...(c.dur ? { dur: c.dur } : {}) })
    }
    // 每镜 3 张（进场 / 运动中 / 停稳）：抽帧带 autoTimes 时渲染进程按 sampleTimes 截，工具层按 sampleSets 拼成每镜一条
    const sets = sampleSetsOf(sheet, 8)
    if(!embedded)window.__mgExtra = Object.assign({}, window.__mgExtra, {
      sampleTimes: sets.flatMap((s) => s.times).slice(0, 24),
      sampleSets: sets,
      reel: {
        look: sheet.look,
        koma,
        total: Math.round(sheet.total * 100) / 100,
        sfx: { n: cues.length, list: cues.slice(0, 60).map((c) => `${c.at}s ${c.id}`) },
        // 排版检查（挂载时按真画布量的）：工具层落地前已经查过一遍，这里是兜底的那一遍
        layout: (() => {
          try {
            return layoutReport(sheet).slice(0, 40)
          } catch (err) {
            return [{ what: 'error', block: false, text: String((err && err.message) || err).slice(0, 200) }]
          }
        })(),
        shots: sheet.shots.map((s) => ({
          t: Math.round(s.t * 100) / 100,
          d: Math.round(s.d * 100) / 100,
          bg: s.bg.kind,
          ...(BGS[s.bg.kind] && BGS[s.bg.kind].program ? { bgProgram: true } : {}),
          cam: s.cam.move,
          ...(s.board ? { groups: new Set(s.items.filter((it) => Number.isInteger(it.group)).map((it) => it.group)).size } : {}),
          // 聚焦跟拍：第几秒推 / 摇到谁、推到几倍 —— 工具层原样报回去，模型改镜头表时有数
          ...(s.focus
            ? { focus: s.focus.beats.map((b) => `${Math.round(b.at * 100) / 100}s→${b.label}×${Math.round(b.zoom * 100) / 100}`) }
            : {}),
          trans: s.trans,
          ...(s.trans === 'whip' ? { whipDir: s.whipDir } : {}),
          items: s.items.map(
            (it) =>
              `${it.kind}${it.enter && it.enter !== 'none' ? `·${it.enter}` : ''}${it.anim ? `~${it.anim}@${Math.round(it.animAt * 100) / 100}s` : ''}${it.layer === 'near' ? '·前景虚焦' : ''}${it.out ? `→${it.out}@${Math.round(it.outAt * 100) / 100}s` : ''}`
          ),
          ...((s.trans === 'zoomin' || (TRANS[s.trans] && TRANS[s.trans].from)) && s.zoomFrom ? { zoomFrom: s.zoomFrom.kind } : {}),
          ...(TRANS[s.trans] && TRANS[s.trans].to && s.transTo ? { transTo: s.transTo.kind } : {}),
          ...(s.dof > 0 ? { dof: s.dof } : {}),
          ...(s.shakes && s.shakes.length ? { shakes: s.shakes.length } : {})
        })),
        notes: sheet.notes
      }
    })

    if(embedded) return {
      canvas:cv,
      ready:Promise.all(pending),
      paint(t,run) {
        const base=ctx
        try{run(base,(surface,at)=>{ctx=surface;draw(at??t)})}
        finally{ctx=base}
      },
      dispose(){

        cv.width=cv.height=1
      }
    }
    if (window.MG && typeof MG.onRender === 'function') MG.onRender((t) => draw(t))
    else draw(0)
    return { plan: sheet, draw }
  }

  window.MGReel = {
    mount,
    plan,
    revealCount,
    // 第四版：真实材质、大画布（组的远近 / 取景）、量字、排版检查（make_reel_scene 落地前在渲染层跑同一套）
    TEXTURES, TEXTURE_KEYS, PROGRAM_BGS, BOARD, boardRates, ratesOf,
    setMeasure, emWidth, labelW, bandW, fitTextItem, breakSpots,
    layerTfOf, screenBoxOf, guardMath, bgAreaOf, bgExtentOf, layoutReport, COVER_KINDS, READ_KINDS,
    LOOKS, LOOK_KEYS,
    BGS, BG_KEYS,
    CAMS, CAM_KEYS,
    COMPS, COMP_KEYS,
    LAYERS, LAYER_KEYS,
    ENTERS, ENTER_KEYS, enterOf, ENTER_HIT,
    TRANS, TRANS_KEYS, TRANS_DIRS, pairSecs,
    DIRS, DIR_KEYS,
    // 第五版：物件自己的动画、设备屏幕、景深 / 震动、前景道具层
    ANIMS, ANIM_KEYS, animState, ANIM_COUNT, stackSchedule,
    SCREEN_DEVICES, SCREEN_DEVICE_KEYS, screenGeom,
    otsuCuts, growLayersFromNearness, growSchedule, growOffsetAt,
    focusDepthAt, shakeAt, DECOR_LAYERS, NEAR_BLUR, matMap,
    // 第六版：动态排版（逐词排版、形状 / 变形、清单、线稿符号、剪影、按底换色）
    phraseLines, phraseLayout, phraseTimes, phraseSec, PHRASE_INS, PHRASE_IN_SEC,
    SHAPE_KINDS, shapeState, shapeDims, checklistLayout, SYMBOLS, symbolBox,
    colorOf, bgHexAt, bgToneAt, silhouetteKey,
    FOCUS, FOCUS_EASES, FOCUS_EASE_KEYS,
    focusAt, focusRates,
    // 自检用：标题描边、贴纸尺寸、取景外框、安全区、抽帧挑停稳那一刻的口径
    titleMetrics, stickerSize, itemBox, safeOf, STICKER_W,
    // 大字的字型（block / flat / serif / script / mono / boxed）
    TITLE_FACES, TITLE_FACE_KEYS,
    calmAt, sampleTimesOf, sampleSetsOf,
    // 第二版：出场 / 待机 / 调色 / 行内标记 / 数字格式 / 自动音效 / 新元件的排版口径
    EXITS, EXIT_KEYS, exitOf,
    IDLES, idleOf,
    TREATS, TREAT_KEYS, gradePixels,
    markLines, plainLines, wrapMarked,
    zhNum, fmtNumber, counterText, badgeText, chartData, docLayout, mapTimes, animSec,
    sfxPlan, SFX, SFX_GAIN,
    TEXT_KINDS, GUARD_KINDS, PLACE_KINDS, FOCUS_KINDS, MARK_STYLES, RAIN_KINDS, MAP_NEEDS_STANDARD,
    // 第七版：抠像主体的样式、换底、换图、字里透画面、3D 透视 / 四角钉、UI 模拟、整屏覆盖层
    keyKeyOf, keepKey, keyPixels, keepPixels, BLENDS, BLEND_KEYS, charOn, bgSwapAt, BG_SWAP_SEC, swapStateOf, fadeSpecOf,
    UI_KINDS, uiLayout
  }
})()
