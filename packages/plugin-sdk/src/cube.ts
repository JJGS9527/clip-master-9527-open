/**
 * .cube 3D LUT 解析（Adobe / Resolve 通用的文本格式）。
 *
 * 只支持 3D LUT（LUT_3D_SIZE）。数据按「红最快、绿其次、蓝最慢」排列，
 * 正好是 WebGL texImage3D 要的布局（x = 红，y = 绿，z = 蓝），解析完可以直接上传。
 */

import { PLUGIN_LIMITS } from './constants'

export type CubeLut = {
  title: string
  /** 边长 N（数据共 N³ 组 RGB） */
  size: number
  domainMin: [number, number, number]
  domainMax: [number, number, number]
  /** N³ × 3 个浮点数，RGB 交错 */
  data: Float32Array
}

export type CubeParseResult = { ok: true; lut: CubeLut } | { ok: false; error: string }

function triple(parts: string[], line: number): [number, number, number] | string {
  if (parts.length !== 3) return `第 ${line} 行应该是 3 个数`
  const values = parts.map(Number)
  if (!values.every(Number.isFinite)) return `第 ${line} 行有不是数字的值`
  return [values[0], values[1], values[2]]
}

export function parseCubeLut(text: string): CubeParseResult {
  if (typeof text !== 'string' || !text.trim()) return { ok: false, error: '文件是空的' }
  let title = ''
  let size = 0
  let domainMin: [number, number, number] = [0, 0, 0]
  let domainMax: [number, number, number] = [1, 1, 1]
  let data: Float32Array | null = null
  let count = 0
  const lines = text.split(/\r?\n/)
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].trim()
    if (!line || line.startsWith('#')) continue
    const lineNo = index + 1
    const head = line.split(/\s+/, 1)[0].toUpperCase()
    if (head === 'TITLE') {
      title = line.slice(5).trim().replace(/^"|"$/g, '').slice(0, 80)
      continue
    }
    if (head === 'LUT_1D_SIZE') return { ok: false, error: '这是 1D LUT（LUT_1D_SIZE），目前只支持 3D LUT' }
    if (head === 'LUT_3D_SIZE') {
      const n = Number(line.split(/\s+/)[1])
      if (!Number.isInteger(n) || n < 2 || n > PLUGIN_LIMITS.lutSize) {
        return { ok: false, error: `LUT_3D_SIZE 要在 2–${PLUGIN_LIMITS.lutSize} 之间（第 ${lineNo} 行）` }
      }
      if (data) return { ok: false, error: `LUT_3D_SIZE 写了两次（第 ${lineNo} 行）` }
      size = n
      data = new Float32Array(n * n * n * 3)
      continue
    }
    if (head === 'DOMAIN_MIN' || head === 'DOMAIN_MAX') {
      const value = triple(line.split(/\s+/).slice(1), lineNo)
      if (typeof value === 'string') return { ok: false, error: value }
      if (head === 'DOMAIN_MIN') domainMin = value
      else domainMax = value
      continue
    }
    if (head === 'LUT_3D_INPUT_RANGE') {
      const parts = line.split(/\s+/).slice(1).map(Number)
      if (parts.length !== 2 || !parts.every(Number.isFinite)) return { ok: false, error: `LUT_3D_INPUT_RANGE 应该是 2 个数（第 ${lineNo} 行）` }
      domainMin = [parts[0], parts[0], parts[0]]
      domainMax = [parts[1], parts[1], parts[1]]
      continue
    }
    if (/^[A-Z_]+$/.test(head)) {
      // 其它关键字（LUT_IN_VIDEO_RANGE 之类）不影响数据，跳过
      continue
    }
    if (!data) return { ok: false, error: `数据出现在 LUT_3D_SIZE 之前（第 ${lineNo} 行）` }
    const value = triple(line.split(/\s+/), lineNo)
    if (typeof value === 'string') return { ok: false, error: value }
    if (count >= size * size * size) return { ok: false, error: `数据比 ${size}³ 多（第 ${lineNo} 行）` }
    data.set(value, count * 3)
    count += 1
  }
  if (!data) return { ok: false, error: '缺少 LUT_3D_SIZE' }
  if (count !== size * size * size) return { ok: false, error: `数据有 ${count} 组，应该是 ${size}³ = ${size * size * size} 组` }
  for (let i = 0; i < 3; i += 1) {
    if (!(domainMax[i] > domainMin[i])) return { ok: false, error: 'DOMAIN_MAX 必须大于 DOMAIN_MIN' }
  }
  return { ok: true, lut: { title, size, domainMin, domainMax, data } }
}
