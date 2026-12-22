/**
 * 价格页表格 → 模型资料（输入价、输出价、上下文）。纯函数，main/aiEval/modelCard.ts 在隐藏窗口里把页面上每张表展开成格子
 * （合并单元格拆开、每格是文字）交给这里。两种排法都认：
 *   一行一个模型：火山方舟「模型名称 | 条件 | 输入(非音频) | … | 输出」，同一个模型分几档时占几行；
 *   一列一个模型：DeepSeek「模型版本 | DeepSeek-V4.1-Flash-1017 | …」，价格各占一行（缓存命中 / 未命中、空闲 / 高峰）。
 * 分档（按输入长度）写第一档加「起」；分时段（空闲 / 高峰）写「低–高」。上下文：表里有「上下文」就用它，
 * 没有时按条件里「输入长度 [0, N]」的最大 N（K token）。
 */

export type Grid = string[][]
export type ParsedCard = { priceIn?: string; priceOut?: string; ctx?: string; row: string; layout: 'row' | 'col' }

/** 比较用的模型名：小写，豆包 / Doubao-Seed 统一，去掉空格、横线、点、括号（「deepseek-flash(1)」的脚注编号也去掉） */
export function normModel(s: string): string {
  return s
    .toLowerCase()
    .replace(/\(\d\)|（\d）/g, '')
    .replace(/豆包|doubao[\s_-]*seed|doubao/g, 'doubaoseed')
    .replace(/[\s_\-.·()（）[\]【】]+/g, '')
}

/** 这一格是不是这个模型：一模一样 3；后面只多了版本日期数字（DeepSeek-V4.1-Flash-1017）2；别的 0（「经济版」不算） */
function matchScore(cell: string, want: string[]): number {
  const c = normModel(cell)
  if (!c) return 0
  let best = 0
  for (const w of want) {
    if (!w) continue
    if (c === w) return 3
    if (c.startsWith(w) && /^\d{3,8}$/.test(c.slice(w.length))) best = Math.max(best, 2)
  }
  return best
}

const isIn = (l: string): boolean => /输入/.test(l) && !/长度|存储/.test(l) && !/(?<!未)命中/.test(l) && !/(?<![非])音频/.test(l)
const isOut = (l: string): boolean => /输出/.test(l) && !/长度|音频|最大/.test(l)
const isCtx = (l: string): boolean => /上下文/.test(l)

const numOf = (s: string): number | null => {
  const m = /(\d+(?:\.\d+)?)/.exec(s.replace(/,/g, ''))
  return m ? Number(m[1]) : null
}
const fmt = (n: number): string => String(Math.round(n * 10000) / 10000)

/** 几档价格写成一个：分时段写「1–2 元」，分档写「3.2 元起」，只有一个写「0.8 元」 */
function priceText(vals: number[], byTime: boolean, unit: string): string | undefined {
  const ok = vals.filter((v) => Number.isFinite(v))
  if (!ok.length) return undefined
  const distinct = [...new Set(ok)]
  if (distinct.length === 1) return `${fmt(distinct[0])} ${unit}`
  if (byTime) return `${fmt(Math.min(...distinct))}–${fmt(Math.max(...distinct))} ${unit}`
  return `${fmt(ok[0])} ${unit}起`
}

function ctxText(raw: string): string | undefined {
  const m = /(\d+(?:\.\d+)?)\s*([kKmM万])/.exec(raw.replace(/,/g, ''))
  if (!m) return undefined
  const n = Number(m[1])
  const u = m[2].toUpperCase()
  if (u === 'K' && n >= 1000) return `${fmt(Math.round((n / 1024) * 10) / 10)}M`
  return `${fmt(n)}${u === '万' ? '万' : u}`
}

const unitOf = (text: string): string => (/\$|美元|usd/i.test(text) ? '美元' : '元')

/** 一行一个模型 */
function byRow(g0: Grid, want: string[]): ParsedCard | null {
  const head = g0[0] ?? []
  // 火山方舟的续行（同一个模型的第二档）在合并的模型名后面还多一个空格子，整行往右错一格：比表头长的行去掉开头的空格子
  const g = g0.map((row, r) => {
    if (!r || row.length <= head.length) return row
    const out = [...row]
    for (let j = 1; j < out.length && out.length > head.length;) {
      if (out[j] === '') out.splice(j, 1)
      else j += 1
    }
    return out
  })
  const hits: number[] = []
  let best = 0
  for (let r = 1; r < g.length; r += 1) {
    const s = Math.max(matchScore(g[r][0] ?? '', want), matchScore(g[r][1] ?? '', want))
    if (s > best) {
      best = s
      hits.length = 0
    }
    if (s && s === best) hits.push(r)
  }
  if (!hits.length) return null
  // 同一个模型的几档要连着（中间夹了别的模型就只取第一段）
  const rows = hits.filter((r, i) => i === 0 || r === hits[i - 1] + 1)
  const cols = head.map((h, j) => ({ j, h }))
  const inCol = cols.find((c) => isIn(c.h))
  const outCol = cols.find((c) => isOut(c.h))
  const ctxCol = cols.find((c) => isCtx(c.h))
  const condCol = cols.find((c) => /条件|档位|区间/.test(c.h))
  const conds = condCol ? rows.map((r) => g[r][condCol.j] ?? '') : []
  const byTime = conds.some((c) => /时段|高峰|空闲|闲时/.test(c))
  const unit = unitOf(`${inCol?.h ?? ''} ${outCol?.h ?? ''}`)
  const vals = (j: number | undefined): number[] => (j === undefined ? [] : rows.map((r) => numOf(g[r][j] ?? '') ?? Number.NaN))
  let ctx = ctxCol ? ctxText(g[rows[0]][ctxCol.j] ?? '') : undefined
  if (!ctx && conds.length) {
    // 「输入长度 [0, 1024]」：最大那一档的上限（K token）就是能放进去的最长输入
    const tops = conds.map((c) => /输入长度[^\d]*\d+(?:\.\d+)?\s*,\s*(\d+(?:\.\d+)?)\s*\]/.exec(c)?.[1]).filter(Boolean).map(Number)
    if (tops.length) ctx = ctxText(`${Math.max(...tops)}K`)
  }
  return {
    layout: 'row',
    priceIn: priceText(vals(inCol?.j), byTime, unit),
    priceOut: priceText(vals(outCol?.j), byTime, unit),
    ...(ctx ? { ctx } : {}),
    row: rows.map((r) => g[r].join(' | ')).join(' / ').slice(0, 400)
  }
}

/** 一列一个模型 */
function byCol(g: Grid, want: string[]): ParsedCard | null {
  let best = 0
  let col = -1
  let headRow = -1
  for (let r = 0; r < g.length; r += 1)
    for (let j = 1; j < g[r].length; j += 1) {
      const s = matchScore(g[r][j] ?? '', want)
      if (s > best) {
        best = s
        col = j
        headRow = r
      }
    }
  if (col < 0) return null
  // 标签占几列：模型名那一行开头和第一格一样的几格（合并单元格拆开后重复）
  const hr = g[headRow]
  let L = 1
  while (L < col && hr[L] === hr[0]) L += 1
  const lines = g.map((row) => ({ label: [...new Set(row.slice(0, L))].join(' '), value: row[col] ?? '' }))
  const ins = lines.filter((x) => isIn(x.label) && numOf(x.value) !== null)
  const outs = lines.filter((x) => isOut(x.label) && numOf(x.value) !== null)
  const byTime = [...ins, ...outs].some((x) => /时段|高峰|空闲|闲时/.test(x.label))
  const unit = unitOf([...ins, ...outs].map((x) => `${x.label} ${x.value}`).join(' '))
  const c = lines.find((x) => isCtx(x.label))
  const ctx = c ? ctxText(c.value) : undefined
  return {
    layout: 'col',
    priceIn: priceText(ins.map((x) => numOf(x.value) ?? Number.NaN), byTime, unit),
    priceOut: priceText(outs.map((x) => numOf(x.value) ?? Number.NaN), byTime, unit),
    ...(ctx ? { ctx } : {}),
    row: lines.filter((x) => x.value && (isIn(x.label) || isOut(x.label) || isCtx(x.label))).map((x) => `${x.label}: ${x.value}`).join(' / ').slice(0, 400)
  }
}

/** 在一页的几张表里找这个模型（names：模型名和别的写法），先找到的那张表为准（火山方舟第一张是常规在线推理） */
export function parseModelCard(tables: Grid[], names: string[]): ParsedCard | null {
  const want = [...new Set(names.map(normModel).filter((s) => s.length >= 3))]
  if (!want.length) return null
  for (const g of tables) {
    if (!g.length) continue
    const r = byRow(g, want) ?? byCol(g, want)
    if (r && (r.priceIn || r.priceOut || r.ctx)) return r
  }
  return null
}
