/**
 * 音效名称 / 描述的「用户覆盖表」：存在用户目录（%APPDATA%\<程序>\sfx-tag-overrides.json），读清单时叠在文件自带的标签上面。
 *
 * 为什么要有它（2026-12-01）：
 * - 无版权音效是随安装包带的（resources\素材\无版权音效），升级重装时整个目录被新包覆盖，
 *   用户右键改过的名称 / 描述写在文件里也会跟着没了；
 * - 装在 Program Files 这类受保护的目录时文件根本写不进去。
 *
 * 做法：
 * - 无版权音效：每次改都记一份到这里（文件写得进去就文件里也写，写不进去只记这里）；
 * - 外部资产音效：照旧写进文件；文件写不进去（没有写权限、只读、被占用）才记这里，之后写成功了就把这一条删掉；
 * - 列表、搜索、AI 读到的名称 / 描述 = 这里有就用这里的，没有才用文件自带的（sfxTags.ts 的 withSfxTags 统一叠）。
 * key = 相对各自根目录的路径（`/` 分隔，Windows 下转小写），所以安装目录换了位置也认得出来。
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { app } from 'electron'
import { mainLog } from './fileLog'

/** free = 无版权音效，freeMusic = 无版权音乐（也随安装包带，和无版权音效一样每次都记），external = 外部资产音效 */
export type SfxOverlayKind = 'free' | 'freeMusic' | 'external'
type Entry = { title: string; description: string; at: string }
type Store = { version: 1; free: Record<string, Entry>; freeMusic: Record<string, Entry>; external: Record<string, Entry> }
/** 允许改名称 / 描述的根目录（sfxTags.ts 的 tagRoots） */
export type SfxTagRoots = { free: string; freeMusic: string; external: string }

const FILE_NAME = 'sfx-tag-overrides.json'
let store: Store | null = null

function overlayFile(): string {
  return join(app.getPath('userData'), FILE_NAME)
}

function load(): Store {
  if (store) return store
  const empty: Store = { version: 1, free: {}, freeMusic: {}, external: {} }
  const file = overlayFile()
  try {
    if (existsSync(file)) {
      const raw = JSON.parse(readFileSync(file, 'utf8')) as Partial<Store>
      store = { version: 1, free: { ...(raw.free ?? {}) }, freeMusic: { ...(raw.freeMusic ?? {}) }, external: { ...(raw.external ?? {}) } }
      return store
    }
  } catch (error) {
    mainLog('sfxTags', 'warn', '音效名称覆盖表读不了，先当成空的（原文件留着没动）', { file, error: error instanceof Error ? error.message : String(error) })
  }
  store = empty
  return store
}

function save(next: Store): void {
  const file = overlayFile()
  mkdirSync(dirname(file), { recursive: true })
  const tmp = `${file}.tmp`
  writeFileSync(tmp, JSON.stringify(next, null, 2), 'utf8')
  renameSync(tmp, file)
}

/** path 相对 root 的 key；不在 root 里返回 null */
function keyIn(root: string, path: string): string | null {
  if (!root) return null
  const base = resolve(root)
  const full = resolve(path)
  const a = process.platform === 'win32' ? base.toLowerCase() : base
  const b = process.platform === 'win32' ? full.toLowerCase() : full
  if (!b.startsWith(a.endsWith(sep) ? a : a + sep)) return null
  const rel = relative(base, full).split(sep).join('/')
  return process.platform === 'win32' ? rel.toLowerCase() : rel
}

/** 这个文件属于哪一类、key 是什么（roots：无版权音效 / 无版权音乐根目录、外部资产「音效」目录） */
export function overlayKeyOf(path: string, roots: SfxTagRoots): { kind: SfxOverlayKind; key: string } | null {
  const free = keyIn(roots.free, path)
  if (free) return { kind: 'free', key: free }
  const music = keyIn(roots.freeMusic, path)
  if (music) return { kind: 'freeMusic', key: music }
  const external = keyIn(roots.external, path)
  if (external) return { kind: 'external', key: external }
  return null
}

/** 覆盖表里这一条（没有返回 undefined） */
export function overlayFor(path: string, roots: SfxTagRoots): { title: string; description: string } | undefined {
  const hit = overlayKeyOf(path, roots)
  if (!hit) return undefined
  const entry = load()[hit.kind][hit.key]
  return entry ? { title: entry.title, description: entry.description } : undefined
}

/** 记一条（覆盖原来的） */
export function setOverlay(kind: SfxOverlayKind, key: string, title: string, description: string): void {
  const cur = load()
  const next: Store = { ...cur, [kind]: { ...cur[kind], [key]: { title, description, at: new Date().toISOString() } } }
  save(next)
  store = next
}

/** 删一条（没有就什么都不做） */
export function dropOverlay(kind: SfxOverlayKind, key: string): void {
  const cur = load()
  if (!cur[kind][key]) return
  const rest = { ...cur[kind] }
  delete rest[key]
  const next: Store = { ...cur, [kind]: rest }
  save(next)
  store = next
}

/** 覆盖表文件在哪（给提示语用） */
export function overlayPath(): string {
  return overlayFile()
}
