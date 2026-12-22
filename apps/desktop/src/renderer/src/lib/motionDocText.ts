/**
 * 编辑区里那段 JSON 文本 ↔ 一份合法 `MotionDoc` 之间的转换与诊断。
 *
 * 单独成一个模块是为了让依赖方向保持单向：
 *
 *     motionDesignStore → motionDesignTools → motionDocText → preview-engine
 *
 * 这里全是纯函数，不碰 store、不碰 DOM，所以能被验证脚本直接喂数据跑。
 */

import { parseMotionDoc, type MotionDoc } from '@kb/preview-engine'

/**
 * 编辑区当前的状态。
 *
 * 刻意把「JSON 语法就不对」和「语法对但 schema 不过」分成两种：
 * 给用户的提示完全不同（前者要看括号和逗号，后者要看字段名和取值范围），
 * 混成一句「文档不合法」等于把最有用的信息扔了。
 */
export type DocStatus =
  | { kind: 'empty' }
  /** JSON.parse 失败。line 是估算出来的出错行（1 起算），用来在编辑区里定位 */
  | { kind: 'syntax'; message: string; line: number | null }
  /** 解析出对象了，但没通过 MotionDoc 校验 */
  | { kind: 'invalid'; message: string; issues: string[] }
  | { kind: 'ok'; doc: MotionDoc; fixes?: string[] }

/**
 * 从 `JSON.parse` 的报错里抠出出错位置，换算成行号。
 *
 * V8 的消息形如 `Unexpected token } in JSON at position 217`，新版本还会带
 * `(line 12 column 3)`。两种都试，拿不到就返回 null —— 宁可不标行号，
 * 也不要标错行让人去看一段没问题的代码。
 */
function errorLine(text: string, error: unknown): number | null {
  const message = error instanceof Error ? error.message : String(error)
  const direct = /line (\d+)/i.exec(message)
  if (direct) {
    const line = Number(direct[1])
    return Number.isFinite(line) && line > 0 ? line : null
  }
  const position = /position (\d+)/i.exec(message)
  if (!position) return null
  const index = Number(position[1])
  if (!Number.isFinite(index) || index < 0) return null
  // 出错位置之前有几个换行，就在第几行
  let line = 1
  for (let i = 0; i < Math.min(index, text.length); i += 1) {
    if (text[i] === '\n') line += 1
  }
  return line
}

/** JSON 里那几个标点的中文名。报错里写「逗号」比写一个孤立的「,」好认得多。 */
const SYMBOL_NAMES: Record<string, string> = {
  ',': '逗号',
  ':': '冒号',
  '}': '右花括号',
  '{': '左花括号',
  ']': '右方括号',
  '[': '左方括号',
  '"': '双引号'
}

/**
 * 把 JSON 报错改写成中文，并去掉那串对用户没用的 position 数字。
 *
 * V8 的报文分两代，两代都要认：
 * - 旧：`Unexpected token } in JSON at position 217`
 * - 新：`Expected ',' or '}' after property value in JSON at position 31 (line 4 column 3)`
 *
 * 只认一代的后果是另一代直接把英文原文漏给用户看 —— 行号已经单独标在编辑区上了，
 * 这句话的全部价值就在于说清「少了什么」，漏出英文等于这个价值归零。
 */
function friendlySyntax(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error)
  if (/unexpected end of json/i.test(raw)) return 'JSON 没写完（括号或引号没闭合）'
  if (/unterminated string/i.test(raw)) return '字符串的引号没闭合'
  if (/bad escaped character/i.test(raw)) return '字符串里有非法的反斜杠转义'
  if (/unexpected non-whitespace/i.test(raw)) return '文档结尾之后还有内容（多了一段或多了个括号）'
  // 新报文：`Expected <期望> after/in ...` —— 直接把期望的符号翻出来最有用
  const expected = /^expected (.+?) (?:after|in) /i.exec(raw)
  if (expected) {
    const want = expected[1]
    if (/double-quoted property name/i.test(want)) return '字段名要用双引号包起来'
    if (/property name/i.test(want)) return '这里应该是字段名（可能多了一个逗号）'
    // `',' or '}'` → `逗号 或 右花括号`。符号名用中文：一个孤零零的「,」在
    // 一行报错里很容易被看漏，写成「逗号」才读得出来
    const symbols = want
      .replace(/'([^']*)'/g, (_all, token: string) => SYMBOL_NAMES[token] ?? `「${token}」`)
      .replace(/\s+or\s+/gi, ' 或 ')
    return `这里少了 ${symbols}`
  }
  if (/unexpected token/i.test(raw)) {
    const token = /unexpected token '?(.)'?/i.exec(raw)?.[1]
    return token ? `这里不该出现「${token}」，检查逗号、引号、括号` : '有个字符放错了，检查逗号、引号、括号'
  }
  if (/expected property name/i.test(raw)) return '缺字段名，或是多了一个逗号'
  return raw
}

/** 看一眼编辑区里的文本现在是什么状态。**这是编辑区和工具共用的唯一判定入口。** */
export function inspectDocText(text: string): DocStatus {
  if (!text.trim()) return { kind: 'empty' }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch (error) {
    return { kind: 'syntax', message: friendlySyntax(error), line: errorLine(text, error) }
  }
  const parsed = parseMotionDoc(raw)
  if (!parsed.ok) return { kind: 'invalid', message: parsed.message, issues: parsed.issues }
  return { kind: 'ok', doc: parsed.doc, ...(parsed.fixes?.length ? { fixes: parsed.fixes } : {}) }
}

/** 一行话概括当前状态，编辑区状态栏用。 */
export function describeDocStatus(status: DocStatus): string {
  if (status.kind === 'empty') return '还没有内容'
  if (status.kind === 'syntax') return status.line ? `第 ${status.line} 行：${status.message}` : status.message
  if (status.kind === 'invalid') return status.message
  const layers = countLayers(status.doc.layers)
  return `${status.doc.kind === 'sticker' ? '贴纸' : '动效'} · ${layers} 个图层 · ${status.doc.params.length} 个参数 · ${status.doc.durationFrames} 帧`
}

/** 递归数图层（group 的子层也算）。 */
export function countLayers(layers: MotionDoc['layers']): number {
  let total = 0
  for (const layer of layers) {
    total += 1
    if (layer.children?.length) total += countLayers(layer.children)
  }
  return total
}

/** 统一的格式化：2 空格缩进。AI 写入和用户点「整理格式」都走这里，风格才一致。 */
export function formatDoc(doc: unknown): string {
  return JSON.stringify(doc, null, 2)
}

/**
 * 编辑区里是不是还是那份没动过的起点模板。
 *
 * 起点模板的 id 每次随机，不能拿 blankDocText() 的原文直接比 —— 以前 hasUnsavedDesign 就这么比，
 * 结果没动过的空白模板也算「有没保存的设计」，载入别的动效时白弹一次确认。这里换掉 id 再比。
 */
export function isBlankDocText(text: string): boolean {
  try {
    const doc = JSON.parse(text) as unknown
    if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return false
    const blank = JSON.parse(blankDocText()) as Record<string, unknown>
    return formatDoc({ ...(doc as Record<string, unknown>), id: blank.id }) === formatDoc(blank)
  } catch {
    return false
  }
}

/**
 * 新建时的起点。
 *
 * 给一份**能直接跑起来**的最小文档，而不是空白或者 `{}`：
 * 用户一打开就能按播放看到东西动，也给模型一个照着改的样板。
 * 这比在提示词里讲十条规则有效得多。
 */
export function blankDocText(): string {
  return formatDoc({
    schema: 1,
    id: `mg-${crypto.randomUUID().slice(0, 8)}`,
    name: '新动效',
    kind: 'motion',
    durationFrames: 120,
    note: '下三分之一标题条：底板擦出、强调条落下、标题上浮，整体淡出',
    params: [
      { key: 'title', label: '标题', type: 'text', group: 'text', default: '这里写标题' },
      { key: 'mainColor', label: '强调色', type: 'color', group: 'look', default: '#ff4d6d' }
    ],
    layers: [
      {
        id: 'card',
        type: 'group',
        props: { x: 0.5, y: 0.8 },
        enter: { preset: 'fadeUp' },
        exit: { preset: 'fade' },
        stagger: 0.06,
        children: [
          {
            id: 'plate',
            type: 'rect',
            props: {
              w: 0.5,
              h: 0.11,
              radius: 0.02,
              fill: 'rgba(18,20,28,0.92)',
              fill2: 'rgba(8,9,14,0.92)',
              shadowColor: 'rgba(0,0,0,0.4)',
              shadowBlur: 0.035,
              shadowY: 0.01
            },
            enter: { preset: 'wipeRight', dur: 0.22 }
          },
          {
            id: 'bar',
            type: 'rect',
            props: { x: -0.245, w: 0.008, h: 0.11, fill: { param: 'mainColor' } },
            enter: { preset: 'wipeDown', dur: 0.15 }
          },
          {
            id: 'title',
            type: 'text',
            props: {
              text: { param: 'title' },
              size: 0.058,
              weight: 800,
              fill: '#ffffff',
              letterSpacing: 0.03
            },
            enter: { preset: 'fadeUp' }
          }
        ]
      }
    ]
  })
}
/** 编辑区里的文本最长多少字符。超了不让存 localStorage，也不让存盘。 */
export const DOC_TEXT_LIMIT = 40_000
