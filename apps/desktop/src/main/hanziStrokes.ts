/**
 * 笔画艺术字的汉字笔画数据（hanzi-writer-data：Make Me a Hanzi 的笔画轮廓 + 中线，按笔顺）。
 *
 * 渲染进程的笔画艺术字（preview-engine/handLetter.ts）逐帧同步绘制，导出也走同一条路，
 * 所以字形数据必须**同步**拿到：这里给一个同步 IPC，每个字只读一次盘（单字 JSON 只有 1–4 KB），
 * 主进程和渲染进程两边都缓存。数据包随 desktop 依赖安装（MG 场景的 kb-mg://lib/hanzi-data 用的也是它）。
 */
import { app } from 'electron'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { mainLog } from './fileLog'

type HanziRaw = { strokes: string[]; medians: number[][][] }

let dataDir: string | null | undefined
const cache = new Map<string, HanziRaw | null>()

/** 从 appPath 往上找 node_modules/hanzi-writer-data（npm workspaces 会提升到仓库根目录） */
function hanziDataDir(): string | null {
  if (dataDir !== undefined) return dataDir
  const starts = [app.getAppPath(), __dirname, process.resourcesPath ?? '']
  for (const start of starts) {
    if (!start) continue
    let dir = resolve(start)
    for (let depth = 0; depth < 8; depth += 1) {
      const candidate = join(dir, 'node_modules', 'hanzi-writer-data')
      if (existsSync(join(candidate, 'package.json'))) {
        dataDir = candidate
        return dataDir
      }
      const parent = dirname(dir)
      if (parent === dir) break
      dir = parent
    }
  }
  dataDir = null
  mainLog('hanzi', 'warn', '找不到 hanzi-writer-data，笔画艺术字的汉字会退回字库兜底')
  return dataDir
}

function readOne(ch: string): HanziRaw | null {
  const hit = cache.get(ch)
  if (hit !== undefined) return hit
  const dir = hanziDataDir()
  let raw: HanziRaw | null = null
  if (dir) {
    const file = join(dir, `${ch}.json`)
    try {
      if (existsSync(file)) {
        const parsed = JSON.parse(readFileSync(file, 'utf8')) as Partial<HanziRaw>
        if (Array.isArray(parsed.strokes) && Array.isArray(parsed.medians)) raw = { strokes: parsed.strokes, medians: parsed.medians }
      }
    } catch (error) {
      mainLog('hanzi', 'warn', '汉字笔画数据读取失败', { ch, detail: error instanceof Error ? error.message : String(error) })
    }
  }
  cache.set(ch, raw)
  return raw
}

/** 一批字的笔画数据；只认 CJK 统一表意文字，其它字符一律 null（防路径穿越） */
export function readHanziStrokes(chars: unknown): Record<string, HanziRaw | null> {
  const out: Record<string, HanziRaw | null> = {}
  if (typeof chars !== 'string') return out
  for (const ch of [...new Set([...chars.slice(0, 400)])]) {
    out[ch] = /^[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]$/.test(ch) ? readOne(ch) : null
  }
  return out
}
