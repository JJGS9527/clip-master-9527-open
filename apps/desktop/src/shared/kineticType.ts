/**
 * 动态文字（Kinetic Typography）的目录和「文案 → 词」那一步（纯函数，自检直接测）。
 * 引擎是 resources/mg/kit/kinetic.js（window.MGKinetic），这里的 key 和引擎的一一对应（自检会比）。
 *
 * ## 参考片里学到的（参考/视频风格/）
 *
 * - 「Smooth 3D Camera movement in After Effects」（逐帧对过 254 帧）：**旋转词块**。新词贴着上一个词（或最近两三个词）的
 *   下边 / 右边 / 上边、缩放到和那条边一样长，拼成一路拐弯的台阶；隔一两个词新词横过来放，镜头在三维里转 90° 把它转正（大多逆时针）。
 *   **真 3D**：字是一张纸、镜头一直斜着透视看它、顺滑地漂；转身那一下，离新词远的那截旧字沿一条线往纸后面折过去（像盒子侧面），过一会儿再展开。
 *   进场大多逐字母从下面淡入浮上来，一部分整词从贴着的那条边翻开（像开门 / 翻页）；最后拉远看整块，最后 0.4 秒顺时针甩走、推近、重运动模糊。
 *   黑底、白字为主，大约三个词里一个上强调色（绿 / 青 / 红 / 橙轮着）；窄长粗黑体，照原文大小写。
 * - 「Kinetic Typography Animation in After Effects」：**鱼眼词流**。白色方格纸上，一句话的几个词错落摆开（左右交错、大小不一），
 *   每个词出来镜头就带模糊甩到它上面停住，一句说完镜头横甩到空地上开下一句；整个画面一层桶形畸变（方格线是弯的、字也弯）。
 *   字只有黑、红、黄；窄长粗黑体、大写。
 * - 扩展的两种（同一套「镜头跟着词走」）：**文字隧道**（词沿纵深排开、镜头往前飞）、**一词一屏**（每个词撑满整屏，硬切）。
 * - 「参考/视频风格/文字动画」里的 Kinetic Typography #3–#6（逐帧看过）：
 *   **升起长阶**（#3：字一行行铺在往远处倒的地面上，镜头低头往前推，近处的旧行变大虚掉；黑 / 绿粗斜体、雾白底 + 地面淡格子）、
 *   **拼字海报**（#4：左对齐两端齐的海报字块，大词右边挂两个上下叠的小词；镜头每个词都甩过去推近，一句说完拉远；墨绿夜底、白 / 薄荷绿）、
 *   **词团甩镜**（#5：方格纸 + 鱼眼，一句一团，粗细 / 斜体混排、每个词歪一点，弹出来或横着拉开）、
 *   **倾斜散字**（#6：词歪着随手撒开、大小悬殊、挨着前几个词，新词从很小弹出来，镜头顺滑地跟）。
 *
 * ## 这一层做什么
 *
 * 文案（一段段话 / 转写的词 / 字幕）→ 一个个「词」（unit）：中文按词切（Intl.Segmenter），「的了是在」这类虚词并到相邻的词里，
 * 太长的拆开；==重点== 标的、数字、每句里最长的那个实词是重点（emph 2），虚词 emph 0；
 * 每个词什么时候出来：有转写词时间就按它（讲到那个字那一刻），只有一句话的起止就按字数分，什么都没有按语速排。
 */

export type KineticStyle = { key: string; name: string; desc: string; theme: string; bestFor: string }

export const KINETIC_STYLES: ReadonlyArray<KineticStyle> = [
  {
    key: 'block',
    name: '旋转词块',
    desc: '真 3D：新词贴着上一个词（或最近两三个词）的下边 / 右边 / 上边、缩放到和那条边一样长，拼成一路拐弯的台阶；隔一两个词新词横过来、镜头在三维里转 90° 把它转正，转身时离新词远的那截旧字往纸后面折过去再展开（像盒子侧面）；镜头一直斜着透视看、顺滑地漂；字母从下面逐个淡入浮上来，部分整词从贴着的边翻开；最后拉远看整块、顺时针甩走',
    theme: 'noir',
    bestFor: '讲故事、金句、片头、歌词 MV（一段话一块）'
  },
  {
    key: 'fisheye',
    name: '鱼眼词流',
    desc: '方格纸上一句话的几个词错落摆开、大小不一，每个词出来镜头就甩到它上面停住，一句说完横甩到下一块空地；整个画面一层鱼眼畸变（格子线是弯的）',
    theme: 'gridPaper',
    bestFor: '说唱、快节奏口播、观点输出'
  },
  {
    key: 'tunnel',
    name: '文字隧道',
    desc: '词沿纵深一个个排开、绕着中心螺旋错开，镜头往前飞，讲到哪个词正好飞到它面前，飞过去它放大消失',
    theme: 'deep',
    bestFor: '递进、倒计时、「然后…然后…」、科技 / 未来感片头'
  },
  {
    key: 'flash',
    name: '一词一屏',
    desc: '每个词撑满整屏、硬切到下一个；重点词反色铺满强调色，虚词变小，摆法轮着换',
    theme: 'mono',
    bestFor: '观点输出、短句重音、开场钩子、卡点'
  },
  {
    key: 'rise',
    name: '升起长阶',
    desc: '字一行行铺在往远处倒的地面上（镜头低头看），新的一行从远处落下来，镜头沿地面往前推，近处的旧行变大、虚掉（景深）；一行一个词或两个短词左右分开，短词放大、长词缩小',
    theme: 'fog',
    bestFor: '金句递进、口号、片头、慢节奏的情绪口播'
  },
  {
    key: 'lockup',
    name: '拼字海报',
    desc: '词拼成左对齐、两端齐的海报字块：一行一个大词，旁边挂两个上下叠的小词；镜头每个词都甩过去推近（横向重运动模糊），一句说完拉远露出整块',
    theme: 'emerald',
    bestFor: '观点 / 宣言、品牌口号、科技 / 商业类口播'
  },
  {
    key: 'cluster',
    name: '词团甩镜',
    desc: '方格纸 + 鱼眼，一句话一团：团里粗细 / 斜体混排、每个词歪一点、大小悬殊，词弹出来或横着拉开；镜头一个词一个词地甩，一句说完甩到下一团',
    theme: 'mintGrid',
    bestFor: '轻快口播、教程、生活方式、Vlog 字幕'
  },
  {
    key: 'scatter',
    name: '倾斜散字',
    desc: '词随手撒在纸上：每个词歪着、大小悬殊、挨着前面的词找空地放（允许压一点边），越攒越满；新词从很小弹大出来，镜头跟着慢慢移、推',
    theme: 'chalk',
    bestFor: '热闹的口播、清单 / 关键词墙、海报感片头'
  }
]

export const KINETIC_THEMES: ReadonlyArray<{ key: string; name: string; desc: string }> = [
  { key: 'noir', name: '黑底彩字', desc: '近黑底、白字为主，按词换绿 / 青 / 红 / 橙（旋转词块那条参考片）' },
  { key: 'gridPaper', name: '方格纸', desc: '白色方格纸、黑红黄三色字（鱼眼词流那条参考片；方格线让人看出镜头在 3D 里动）' },
  { key: 'deep', name: '深空', desc: '深蓝黑底 + 青粉黄发光字 + 一圈圈纵深框和星点（文字隧道默认）' },
  { key: 'mono', name: '白底黑字', desc: '暖白底、黑字、一种红（一词一屏默认；重点词整屏反成红底）' },
  { key: 'neon', name: '霓虹', desc: '深紫底 + 粉青黄发光字，夜景 / 电子 / 说唱' },
  { key: 'paper', name: '真实纸面', desc: '真实的米白纸面照片 + 黑字 + 红蓝黄，复古、手作、讲解' },
  { key: 'kraft', name: '牛皮纸', desc: '真实牛皮纸照片 + 深字 + 米白 / 红，复古、品牌史' },
  { key: 'transparent', name: '透明叠加', desc: '没有底，白字带深色描边 —— 叠在口播画面上（人还在，字在前面飞）' },
  { key: 'fog', name: '雾白地面', desc: '中间发白四周发灰的雾面 + 地面淡格子，黑字 + 绿，字带软阴影（升起长阶默认）' },
  { key: 'emerald', name: '墨绿夜', desc: '近黑底、左上一团墨绿的光，白字 + 薄荷绿（拼字海报默认）' },
  { key: 'mintGrid', name: '方格纸·绿', desc: '浅灰方格纸，黑字 + 绿（词团甩镜默认）' },
  { key: 'chalk', name: '浅灰纸', desc: '平平的浅灰纸，黑字 + 绿（倾斜散字默认）' }
]

export const KINETIC_FACES: ReadonlyArray<{ key: string; name: string; desc: string }> = [
  { key: 'condensed', name: '窄长粗黑', desc: '参考片那种（西文 Impact 系、中文横向收窄），鱼眼词流 / 隧道里重点词西文自动大写（旋转词块照原文大小写）；旋转词块 / 鱼眼词流 / 隧道默认' },
  { key: 'heavy', name: '宽粗黑', desc: '方正厚重，一词一屏默认' },
  { key: 'serif', name: '粗衬线', desc: '书卷 / 人文 / 历史' },
  { key: 'geo', name: '圆润粗黑', desc: '几何圆润的粗黑（Montserrat 系，没装就用系统粗黑），拼字海报 / 词团甩镜 / 倾斜散字默认；词团甩镜里会自动粗细 / 斜体混排' },
  { key: 'geoItalic', name: '圆润粗斜', desc: '圆润粗黑的斜体，升起长阶默认' }
]

export const KINETIC_LENSES: ReadonlyArray<{ key: string; name: string }> = [
  { key: 'auto', name: '按风格（默认）' },
  { key: 'subtle', name: '轻一点' },
  { key: 'strong', name: '重一点' },
  { key: 'none', name: '关（不要鱼眼 / 透视）' }
]

const norm = (v: unknown): string => (typeof v === 'string' ? v.trim().toLowerCase().replace(/\s+/g, '') : '')
function resolveIn(list: ReadonlyArray<{ key: string; name: string }>, v: unknown): string | null {
  const s = norm(v)
  if (!s) return null
  const hit = list.find((x) => x.key.toLowerCase() === s || norm(x.name) === s) ?? list.find((x) => norm(x.name).includes(s) || s.includes(norm(x.name)))
  return hit ? hit.key : null
}
const STYLE_ALIASES: Record<string, string> = {
  词块: 'block', 旋转: 'block', '3d': 'block', 'smooth3d': 'block', 方块: 'block',
  鱼眼: 'fisheye', 方格: 'fisheye', kinetic: 'fisheye', 甩镜: 'fisheye',
  隧道: 'tunnel', 穿梭: 'tunnel', 纵深: 'tunnel',
  一词一屏: 'flash', 闪字: 'flash', 快闪: 'flash', 单词: 'flash',
  长阶: 'rise', 升起: 'rise', 地面: 'rise', 景深: 'rise', 往前推: 'rise',
  海报: 'lockup', 拼字: 'lockup', 字块: 'lockup', 排版海报: 'lockup',
  词团: 'cluster', 混排: 'cluster', 方格鱼眼: 'cluster',
  散字: 'scatter', 倾斜: 'scatter', 撒字: 'scatter', 拼贴字: 'scatter'
}
export const resolveKineticStyle = (v: unknown): string | null => resolveIn(KINETIC_STYLES, v) ?? STYLE_ALIASES[norm(v)] ?? null
export const resolveKineticTheme = (v: unknown): string | null => resolveIn(KINETIC_THEMES, v)
export const resolveKineticFace = (v: unknown): string | null => resolveIn(KINETIC_FACES, v)
export const resolveKineticLens = (v: unknown): string | null => resolveIn(KINETIC_LENSES, v)

/** 场景页面：动态文字引擎，参数在 MG.params.kinetic */
export const KINETIC_SCENE_HTML = ['<script src="kb-mg://lib/mg/kit/kinetic.js"></script>', '<script>MGKinetic.mount(MG.params.kinetic)</script>', ''].join('\n')

// ── 文案 → 词 ──────────────────────────────────────────────────────

/** 一段话：text 必有；at / end 是这段话在场景里的起止秒（可选）；words 是转写的词（带时间，可选） */
export type KineticPhrase = { text: string; at?: number; end?: number; words?: Array<{ text: string; at: number; end: number }> }
/** 一个词（交给引擎的） */
export type KineticUnit = { text: string; at: number; end: number; emph: 0 | 1 | 2; phrase: number }

/** 中文虚词：单独出来没意思，并到相邻的词里（「的」「了」「是」…） */
const ZH_STOP = new Set(
  '的 了 是 在 和 与 就 都 也 很 把 被 让 给 对 向 从 而 且 但 所以 因为 这 那 这个 那个 一个 我 你 他 她 它 我们 你们 他们 吗 呢 吧 啊 呀 嘛 着 过 还 又 才 会 要 能 不 没 有 啦 哦 嗯 呃 就是 然后 其实'.split(' ')
)
const EN_STOP = new Set(
  'a an the of to in on at by for with and or but so as is are was were be been am it its this that these those i you he she we they my your his her our their me him us them do does did not no yes if then than there here from into up out about just very'.split(' ')
)
const PUNCT = /^[\s\p{P}\p{S}]+$/u
const CJK = /[\u2e80-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/
const isCjkText = (s: string): boolean => CJK.test(s)
/** 一个词「多长」：中文按字数、西文按字母 / 2.8（一个英文词差不多一个中文字的时长） */
const weightOf = (s: string): number => {
  let w = 0
  for (const ch of s) w += CJK.test(ch) ? 1 : /[a-z0-9]/i.test(ch) ? 0.36 : 0
  return Math.max(0.6, w)
}
const isStop = (s: string): boolean => (isCjkText(s) ? ZH_STOP.has(s) : EN_STOP.has(s.toLowerCase()))
/** 去掉虚词以后还剩多长（挑重点词用：「这是一个」再长也不是重点） */
const ZH_STOP_LIST = [...ZH_STOP].sort((a, b) => b.length - a.length)
function contentWeight(s: string): number {
  if (!isCjkText(s)) return s
    .split(/\s+/)
    .filter((w) => w && !EN_STOP.has(w.toLowerCase()))
    .reduce((n, w) => n + w.length * 0.36, 0)
  let rest = s
  for (const w of ZH_STOP_LIST) rest = rest.split(w).join('')
  return weightOf(rest) * (rest.length ? 1 : 0)
}
const isNumber = (s: string): boolean => /\d/.test(s)

/** stopPending：合并虚词时临时打的标（这一段是个前置虚词，等着并进下一个） */
type Seg = { text: string; emph: boolean; from: number; to: number; stopPending?: boolean }

/** ==重点== 拆出来：返回去掉标记的纯文本 + 每个字是不是重点 */
function parseMarks(raw: string): { plain: string; marked: boolean[] } {
  let plain = ''
  const marked: boolean[] = []
  let on = false
  const parts = raw.split('==')
  parts.forEach((p, i) => {
    if (i > 0) on = !on
    for (const ch of p) {
      plain += ch
      marked.push(on)
    }
  })
  return { plain, marked }
}

/** 一段话切词（中文按词、西文按空格），标点并到前一个词，返回在纯文本里的起止下标（按 UTF-16） */
function segmentText(plain: string): Array<{ text: string; from: number; to: number }> {
  const out: Array<{ text: string; from: number; to: number }> = []
  const Seg = (Intl as unknown as { Segmenter?: new (l: string, o: { granularity: string }) => { segment: (s: string) => Iterable<{ segment: string; index: number }> } }).Segmenter
  const pieces: Array<{ segment: string; index: number }> = []
  if (typeof Seg === 'function') {
    for (const p of new Seg('zh', { granularity: 'word' }).segment(plain)) pieces.push({ segment: p.segment, index: p.index })
  } else {
    // 没有 Segmenter：西文按空格、中文每两个字一段
    const re = /[A-Za-z0-9'’.%$-]+|[\u2e80-\u9fff]{1,2}|\s+|./gu
    let m: RegExpExecArray | null
    while ((m = re.exec(plain))) pieces.push({ segment: m[0], index: m.index })
  }
  for (const p of pieces) {
    if (/^\s+$/.test(p.segment)) continue
    if (PUNCT.test(p.segment)) {
      // 标点：问号 / 感叹号 / 百分号跟着前一个词，其余丢掉
      const last = out[out.length - 1]
      if (last && /[?？!！%]/.test(p.segment)) {
        last.text += p.segment.replace(/[^?？!！%]/g, '')
        last.to = p.index + p.segment.length
      }
      continue
    }
    out.push({ text: p.segment, from: p.index, to: p.index + p.segment.length })
  }
  return out
}

/**
 * 一段话 → 词：虚词并到下一个（太长就并到上一个）；数字和后面的量词 / 单位并在一起；一个词太长（中文 > 6 字、西文 > 16 字母）拆开。
 * maxChars：一个词最多几个中文字（一词一屏可以长一点）。
 */
export function splitPhrase(raw: string, opts: { maxChars?: number } = {}): Seg[] {
  const { plain, marked } = parseMarks(String(raw || ''))
  const maxChars = opts.maxChars ?? 4
  const segs0 = segmentText(plain).map((s) => ({ ...s, emph: marked.slice(s.from, s.to).some(Boolean) }))
  // 同一个 ==…== 里被切开的几段并回一个词（「==气场==」不能拆成「气」「场」）
  const segs: Seg[] = []
  for (const s of segs0) {
    const prev = segs[segs.length - 1]
    if (prev && prev.emph && s.emph && plain.slice(prev.to, s.from).trim() === '' && marked.slice(prev.from, s.to).every(Boolean)) {
      prev.text = isCjkText(prev.text) || isCjkText(s.text) ? prev.text + s.text : `${prev.text} ${s.text}`
      prev.to = s.to
    } else segs.push({ ...s })
  }
  const merged: Seg[] = []
  const len = (s: string): number => (isCjkText(s) ? [...s].length : s.length / 3.2)
  const joinText = (a: string, b: string): string => (isCjkText(a) || isCjkText(b) ? a + b : `${a} ${b}`)
  for (let i = 0; i < segs.length; i += 1) {
    const s = segs[i] as Seg
    const prev = merged[merged.length - 1]
    // 数字后面跟单位 / 量词（2 美元、30 天、1GHz）
    if (prev && isNumber(prev.text) && !isNumber(s.text) && len(s.text) <= 2 && len(prev.text) + len(s.text) <= maxChars + 1) {
      prev.text = joinText(prev.text, s.text)
      prev.to = s.to
      prev.emph = prev.emph || s.emph
      continue
    }
    // 上一个是虚词：并进这个（「的 + 人」→「的人」不好看，所以只并「在 + 中国」这种前置的；中文后置的「的 / 了」并到前一个）
    if (prev && prev.stopPending && len(prev.text) + len(s.text) <= maxChars + 1) {
      prev.text = joinText(prev.text, s.text)
      prev.to = s.to
      prev.emph = prev.emph || s.emph
      prev.stopPending = false
      continue
    }
    if (isStop(s.text) && !s.emph) {
      // 后置的（的 / 了 / 吗…）并到前一个；前置的（在 / 是 / a / in…）等着并进下一个（「是这个」「in Russia」），最后一个才往前并
      const postfix = isCjkText(s.text) && /^[的了着过吗呢吧啊呀嘛啦哦]$/.test(s.text)
      const last = i === segs.length - 1
      if (prev && (postfix || last) && !prev.stopPending && (postfix || len(prev.text) + len(s.text) <= maxChars + 1)) {
        prev.text = joinText(prev.text, s.text)
        prev.to = s.to
        continue
      }
      merged.push({ ...s, stopPending: true })
      continue
    }
    merged.push({ ...s })
  }
  // 单个汉字成不了一个词（「百分之」切出来的「之」、「帮你省下」的「帮」）：并到前一个，前一个太长就并到后一个
  for (let i = 0; i < merged.length; i += 1) {
    const s = merged[i] as Seg
    if (!isCjkText(s.text) || [...s.text].length !== 1 || s.emph || merged.length < 2) continue
    const prev = merged[i - 1]
    const next = merged[i + 1]
    // 重点词不并别的字进去（==气场== 后面的「拉」并到下一个，不变成「气场拉」）
    if (prev && !prev.emph && !isNumber(prev.text) && len(prev.text) + 1 <= maxChars + 1) {
      prev.text += s.text
      prev.to = s.to
      merged.splice(i, 1)
      i -= 1
    } else if (next && len(next.text) + 1 <= maxChars + 1) {
      next.text = s.text + next.text
      next.from = s.from
      next.emph = next.emph || s.emph
      merged.splice(i, 1)
      i -= 1
    }
  }
  // 拆太长的（中文按字数对半）
  const out: Seg[] = []
  for (const s of merged) {
    delete s.stopPending
    const chars = [...s.text]
    if (isCjkText(s.text) && chars.length > maxChars + 2) {
      const n = Math.ceil(chars.length / Math.ceil(chars.length / maxChars))
      for (let k = 0; k < chars.length; k += n) {
        const piece = chars.slice(k, k + n).join('')
        // 每一截从原文里它自己那个字开始（按字时间对齐要用）
        const from = s.from + chars.slice(0, k).join('').length
        out.push({ text: piece, emph: s.emph, from, to: from + piece.length })
      }
    } else out.push(s)
  }
  return out
}

/**
 * 一组话 → 词（带时间、重点）：
 * - 有 words（转写的词，场景秒）：按字对齐，词出来的时间 = 它第一个字开口的时间；
 * - 只有 at / end：这段时间按字数分；
 * - 都没有：按语速排（中文每秒 4.6 个字、西文每秒 2.6 个词），段与段之间停 0.3 秒。
 * 词太短（< minSec）就并到前一个。返回 { units, total, notes }。
 */
export function buildUnits(
  phrases: KineticPhrase[],
  opts: { maxChars?: number; minSec?: number; emphasize?: string[]; startAt?: number } = {}
): { units: KineticUnit[]; total: number; notes: string[] } {
  const notes: string[] = []
  const units: KineticUnit[] = []
  const minSec = opts.minSec ?? 0.16
  const extra = (opts.emphasize ?? []).map((s) => s.trim()).filter(Boolean)
  let cursor = opts.startAt ?? 0.15
  phrases.forEach((p, pi) => {
    const segs = splitPhrase(p.text, { maxChars: opts.maxChars })
    if (!segs.length) return
    const weights = segs.map((s) => weightOf(s.text))
    const sum = weights.reduce((a, b) => a + b, 0)
    let at = typeof p.at === 'number' ? p.at : cursor
    let end = typeof p.end === 'number' && p.end > at ? p.end : at + Math.max(0.6, sum / 4.6 + segs.length * 0.06)
    // 按字的开口时间：words 的字逐个摊到 plain 的字上
    const plain = parseMarks(p.text).plain
    let charTime: number[] | null = null
    if (p.words && p.words.length) {
      charTime = []
      const flat: Array<{ ch: string; t: number }> = []
      for (const w of p.words) {
        const chars = [...String(w.text || '')].filter((ch) => !PUNCT.test(ch))
        chars.forEach((ch, k) => flat.push({ ch: ch.toLowerCase(), t: w.at + ((w.end - w.at) * k) / Math.max(1, chars.length) }))
      }
      let fi = 0
      let last = p.words[0]?.at ?? at
      for (const ch of plain) {
        const c = ch.toLowerCase()
        if (PUNCT.test(ch)) {
          for (let k = 0; k < ch.length; k += 1) charTime.push(last)
          continue
        }
        // 往前找同一个字（转写和文案大多一样；对不上就沿用上一个时间）
        let hit = -1
        for (let j = fi; j < Math.min(flat.length, fi + 6); j += 1) if ((flat[j] as { ch: string }).ch === c) {
          hit = j
          break
        }
        if (hit >= 0) {
          last = (flat[hit] as { t: number }).t
          fi = hit + 1
        } else if (fi < flat.length) {
          last = (flat[fi] as { t: number }).t
          fi += 1
        }
        for (let k = 0; k < ch.length; k += 1) charTime.push(last)
      }
      at = p.words[0]?.at ?? at
      end = Math.max(at + 0.3, p.words[p.words.length - 1]?.end ?? end)
    }
    let acc = 0
    const span = end - at
    const local: KineticUnit[] = []
    segs.forEach((s, k) => {
      const t = charTime && charTime[s.from] !== undefined ? (charTime[s.from] as number) : at + (span * acc) / sum
      acc += weights[k] as number
      let emph: 0 | 1 | 2 = s.emph || isNumber(s.text) || extra.some((e) => s.text.includes(e)) ? 2 : isStop(s.text) ? 0 : 1
      if (emph === 1 && [...s.text].length === 1 && isCjkText(s.text) && ZH_STOP.has(s.text)) emph = 0
      local.push({ text: s.text, at: Math.round(t * 1000) / 1000, end: 0, emph, phrase: pi })
    })
    // 每句至少一个重点：实词最长的那个（虚词不算长度；一样长取后面的 —— 中文的重点多在句尾）
    if (!local.some((u) => u.emph === 2) && local.length >= 2) {
      let best = -1
      let bestW = 0
      local.forEach((u, k) => {
        if (u.emph === 0) return
        const w = contentWeight(u.text)
        if (w > 0 && w >= bestW) {
          best = k
          bestW = w
        }
      })
      if (best >= 0) (local[best] as KineticUnit).emph = 2
    }
    local.forEach((u, k) => {
      const next = local[k + 1]
      u.end = Math.round((next ? next.at : end) * 1000) / 1000
    })
    // 太短的并到前一个（说得太快，一闪而过看不清）
    for (let k = 1; k < local.length; k += 1) {
      const u = local[k] as KineticUnit
      const prev = local[k - 1] as KineticUnit
      if (u.end - u.at < minSec && prev.end - prev.at < minSec * 3) {
        prev.text = isCjkText(prev.text) || isCjkText(u.text) ? prev.text + u.text : `${prev.text} ${u.text}`
        prev.end = u.end
        prev.emph = Math.max(prev.emph, u.emph) as 0 | 1 | 2
        local.splice(k, 1)
        k -= 1
      }
    }
    units.push(...local)
    cursor = end + 0.3
  })
  for (let k = 0; k < units.length; k += 1) {
    const u = units[k] as KineticUnit
    const next = units[k + 1]
    if (next && u.end > next.at) u.end = next.at
    if (u.end <= u.at) u.end = u.at + 0.1
  }
  const fast = units.filter((u) => u.end - u.at < minSec).length
  if (fast) notes.push(`${fast} 个词不到 ${minSec} 秒就换下一个（说得很快），看着会一闪而过`)
  const total = units.length ? (units[units.length - 1] as KineticUnit).end : 0
  return { units, total, notes }
}

/**
 * 一段长文案 → 一句句（按句号 / 问号 / 感叹号 / 换行 / 逗号切，一句太长按逗号再切）。
 * 西文的句点后面跟空格也算一句完（「3.5」这种数字里的点不算）。
 */
export function splitScript(text: string, maxChars = 22): string[] {
  const parts = String(text || '')
    .split(/(?<=[。！？!?；;…\n])|\n+|(?<=[^\d\s.]\.)\s+/u)
    .map((s) => s.trim())
    .filter(Boolean)
  const out: string[] = []
  for (const p of parts) {
    if (weightOf(p) <= maxChars) {
      out.push(p)
      continue
    }
    let cur = ''
    for (const piece of p.split(/(?<=[，,、：:])/u)) {
      if (cur && weightOf(cur + piece) > maxChars) {
        out.push(cur.trim())
        cur = ''
      }
      cur += piece
    }
    if (cur.trim()) out.push(cur.trim())
  }
  return out.map((s) => s.replace(/[，,。；;：:、]+$/u, '').trim()).filter(Boolean)
}
