/**
 * 三维动效 风格2「方块心事」的用户零件库：AI / 用户新设计的图形（和内置图形同一种 ops 格式，见 shared/blockfieldParts.ts）
 * 用 blockfield_parts save 存到这里（本机，跨工程通用），之后每次用这个风格都能按 id 直接用 —— 零件越用越多，不用每次重新画。
 * 存在 localStorage（和会话、预设一样跟着用户数据目录走）；内置图形同名时以内置为准（内置的不能被覆盖，要改就换个 id）。
 */
import { BF_SHAPES, validateShape, type BfShape } from '../../../shared/blockfieldParts'

const KEY = 'kb.editor7.blockfieldShapes.v1'

function read(): BfShape[] {
  try {
    const raw = localStorage.getItem(KEY)
    const list = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(list) ? (list.filter((s) => s && typeof s === 'object' && typeof (s as BfShape).id === 'string') as BfShape[]) : []
  } catch {
    return []
  }
}

function write(list: BfShape[]): void {
  localStorage.setItem(KEY, JSON.stringify(list))
}

/** 用户存的图形 */
export function userBlockShapes(): BfShape[] {
  return read()
}

/** 内置 + 用户（同 id 内置优先） */
export function allBlockShapes(): BfShape[] {
  const builtin = new Set(BF_SHAPES.map((s) => s.id))
  return [...BF_SHAPES, ...read().filter((s) => !builtin.has(s.id))]
}

export function isBuiltinBlockShape(id: string): boolean {
  return BF_SHAPES.some((s) => s.id === id)
}

/** 存一个图形：检查格式，内置的 id 不能用；同 id 的用户图形要 overwrite 才覆盖。返回问题清单（空 = 存好了） */
export function saveBlockShape(shape: BfShape, overwrite: boolean): string[] {
  if (isBuiltinBlockShape(shape.id)) return [`「${shape.id}」是内置图形的 id，换一个（比如 ${shape.id}-2 或者更具体的名字）`]
  const list = read()
  const others = list.filter((s) => s.id !== shape.id)
  const errs = validateShape(shape, [...BF_SHAPES, ...others])
  if (errs.length) return errs
  if (!overwrite && list.some((s) => s.id === shape.id)) return [`用户零件库里已经有「${shape.id}」了：要覆盖传 overwrite:true，或者换个 id`]
  const clean: BfShape = {
    id: shape.id,
    name: shape.name.trim(),
    tags: Array.isArray(shape.tags) ? shape.tags.map(String).filter(Boolean).slice(0, 12) : [],
    ...(typeof shape.base === 'number' ? { base: shape.base } : {}),
    ...(typeof shape.soft === 'number' ? { soft: shape.soft } : {}),
    ...(Array.isArray(shape.focus) ? { focus: shape.focus } : {}),
    ...(Array.isArray(shape.drips) ? { drips: shape.drips } : {}),
    ...(Array.isArray(shape.textPos) && shape.textPos.length === 2 && shape.textPos.every((v) => typeof v === 'number') ? { textPos: shape.textPos } : {}),
    ops: shape.ops
  }
  write([...others, clean])
  return []
}

export function deleteBlockShape(id: string): boolean {
  const list = read()
  const next = list.filter((s) => s.id !== id)
  if (next.length === list.length) return false
  write(next)
  return true
}
