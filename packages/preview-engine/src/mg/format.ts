/**
 * 数字格式化（计数器、图表标签、数据贴纸共用）：万 / 亿 / 万亿、SI（k M B T）、百分比、
 * 有效数字 / 固定小数、千分位、进位提升（9999.6万 → 1亿）、去尾零。
 *
 * 计数动画的规则：整个补间期间小数位固定为终值的小数位，数字不会一会儿 1 位一会儿 3 位地抖。
 *
 * 来源：d3-format / 中文单位规则（报告 17）、netdata 自动精度（29）、echarts 数值标签动画（18）。
 */

export interface NumberFormat {
  /** auto：≥ unitThreshold 用万/亿，否则普通；full：普通带千分位；wan / yi：强制单位；si：k M B T；pct：百分比 */
  mode?: 'auto' | 'full' | 'wan' | 'yi' | 'si' | 'pct' | 'plain'
  /** 有效数字（默认 3） */
  digits?: number
  /** 或者固定小数位（优先于 digits） */
  decimals?: number
  /** 去掉末尾的 .0（默认 true） */
  trim?: boolean
  /** 千分位：auto = 整数部分 ≥ 5 位才分组 */
  group?: 'auto' | boolean
  prefix?: string
  suffix?: string
  /** auto 模式下多大才开始用单位（默认 1e4） */
  unitThreshold?: number
  /** 负号 */
  minus?: string
  /** 正数前面加 + */
  sign?: boolean
}

const ZH_UNITS: Array<[number, string]> = [
  [1e12, '万亿'],
  [1e8, '亿'],
  [1e4, '万']
]
const SI_UNITS: Array<[number, string]> = [
  [1e12, 'T'],
  [1e9, 'B'],
  [1e6, 'M'],
  [1e3, 'k']
]

function roundSig(v: number, digits: number): number {
  if (v === 0 || !Number.isFinite(v)) return v
  const d = Math.max(1, Math.min(15, Math.round(digits)))
  const p = Math.floor(Math.log10(Math.abs(v)))
  const m = Math.pow(10, d - 1 - p)
  return Math.round(v * m) / m
}

/** 数值本身的小数位（1.25 → 2） */
export function decimalsOf(v: number): number {
  if (!Number.isFinite(v) || Number.isInteger(v)) return 0
  const s = String(v)
  const e = /e-(\d+)$/.exec(s)
  if (e) return Number(e[1]) + (s.split('e')[0].split('.')[1]?.length ?? 0)
  return s.split('.')[1]?.length ?? 0
}

/** 实时数值的自动精度（netdata） */
export function autoDecimals(v: number): number {
  const a = Math.abs(v)
  if (a >= 1000) return 0
  if (a >= 10) return 1
  if (a >= 0.1) return 2
  if (a >= 0.01) return 4
  if (a >= 0.001) return 5
  if (a >= 1e-4) return 6
  return 7
}

function toFixedSmart(v: number, fmt: NumberFormat, fallbackDigits: number): string {
  let s: string
  if (fmt.decimals !== undefined) s = v.toFixed(Math.max(0, Math.min(10, Math.round(fmt.decimals))))
  else {
    const r = roundSig(v, fmt.digits ?? fallbackDigits)
    const intDigits = Math.max(1, Math.floor(Math.log10(Math.abs(r) || 1)) + 1)
    const dec = Math.max(0, (fmt.digits ?? fallbackDigits) - intDigits)
    s = r.toFixed(Math.min(10, dec))
  }
  if (fmt.trim !== false && s.includes('.')) s = s.replace(/\.?0+$/, '')
  return s
}

function groupInt(s: string, group: NumberFormat['group']): string {
  const [int, frac] = s.split('.')
  const digits = int.replace('-', '')
  const should = group === true || (group !== false && digits.length >= 5)
  if (!should) return s
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${int.startsWith('-') ? '-' : ''}${grouped}${frac !== undefined ? `.${frac}` : ''}`
}

/** 按单位表选单位并做进位提升 */
function withUnits(abs: number, units: Array<[number, string]>, fmt: NumberFormat, threshold: number): string | null {
  if (abs < threshold) return null
  for (let i = 0; i < units.length; i += 1) {
    const [base, name] = units[i]
    if (abs < base) continue
    let body = toFixedSmart(abs / base, fmt, 3)
    // 进位提升：9999.6万 四舍五入成 10000万 → 1亿
    if (i > 0 && Number(body) * base >= units[i - 1][0]) {
      const [upBase, upName] = units[i - 1]
      body = toFixedSmart(abs / upBase, fmt, 3)
      return `${body}${upName}`
    }
    return `${body}${name}`
  }
  return null
}

/** 格式化一个数（万/亿/SI/百分比/千分位） */
export function formatNumber(x: number, fmt: NumberFormat = {}): string {
  if (!Number.isFinite(x)) return String(x)
  const mode = fmt.mode ?? 'auto'
  const prefix = fmt.prefix ?? ''
  const suffix = fmt.suffix ?? ''
  const neg = x < 0
  const abs = Math.abs(x)
  let body: string
  if (mode === 'pct') {
    body = `${toFixedSmart(abs * 100, fmt, 3)}%`
  } else if (mode === 'wan') {
    body = `${toFixedSmart(abs / 1e4, fmt, 3)}万`
  } else if (mode === 'yi') {
    body = `${toFixedSmart(abs / 1e8, fmt, 3)}亿`
  } else if (mode === 'si') {
    body = withUnits(abs, SI_UNITS, fmt, 1e3) ?? toFixedSmart(abs, fmt, 3)
  } else if (mode === 'plain') {
    body = fmt.decimals !== undefined || fmt.digits !== undefined ? toFixedSmart(abs, fmt, 3) : String(abs)
  } else {
    const threshold = fmt.unitThreshold ?? 1e4
    const unit = mode === 'auto' ? withUnits(abs, ZH_UNITS, fmt, threshold) : null
    if (unit) body = unit
    else {
      const raw = fmt.decimals !== undefined || fmt.digits !== undefined ? toFixedSmart(abs, fmt, 15) : String(Math.round(abs * 1e10) / 1e10)
      body = groupInt(raw, fmt.group ?? 'auto')
    }
  }
  const sign = neg ? (fmt.minus ?? '-') : fmt.sign && x > 0 ? '+' : ''
  return `${sign}${prefix}${body}${suffix}`
}

/**
 * 计数动画在 u 处显示的文字：from→to，小数位固定为两端小数位的最大值（整个补间不抖动）。
 */
export function countText(from: number, to: number, u: number, fmt: NumberFormat = {}): string {
  const v = from + (to - from) * u
  if (fmt.mode && fmt.mode !== 'plain' && fmt.mode !== 'full' && fmt.decimals === undefined) return formatNumber(v, fmt)
  const decimals = fmt.decimals ?? Math.max(decimalsOf(from), decimalsOf(to))
  return formatNumber(v, { ...fmt, decimals, trim: fmt.trim ?? false })
}
