/**
 * 技能效果预览视频的目录（见 shared/skillPreview.ts）。
 *
 * 和转场预览素材同一个找法（transitionPreview.ts 的 clipDirCandidates）：
 * 环境变量 KB_OPEN_SKILL_PREVIEW_DIR > 打包资源 `resources\素材\技能预览` > `库` 的同级 `素材\技能预览`
 * > 从 cwd 往上找。找到的目录登记进 kb-media 白名单 —— 不登记的话 <video> 一律 403，界面上只是一片黑。
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { app } from 'electron'
import type { SkillPreviewItem, SkillPreviewList, SkillPreviewStyle } from '../shared/skillPreview'
import { mainLog } from './fileLog'
import { resolveLibRoot } from './localRuntime'
import { registerMediaRoot } from './paths'

const DIR_PARTS = ['素材', '技能预览']
const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,63}$/
/** `<slug>--<风格 id>`：slug 和风格 id 里都不会有连着的两个 - */
const STYLE_RE = /^([a-z0-9]+(?:-[a-z0-9]+)*)--([a-z0-9]+(?:-[a-z0-9]+)*)$/
const CREDITS_FILE = '素材说明.txt'
const STYLES_FILE = 'styles.json'

type StyleMeta = { id: string; name: string; desc?: string; hint?: string; group?: string; pending?: boolean; portrait?: boolean }

/** styles.json → slug → 风格清单（按文件里的顺序）。读不了 / 格式不对就当没有，风格名退回 id */
function readStyleMeta(dir: string): Map<string, StyleMeta[]> {
  const out = new Map<string, StyleMeta[]>()
  const file = join(dir, STYLES_FILE)
  if (!existsSync(file)) return out
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8')) as { skills?: unknown }
    const skills = raw && typeof raw.skills === 'object' && raw.skills ? (raw.skills as Record<string, unknown>) : {}
    for (const [slug, list] of Object.entries(skills)) {
      if (!SLUG_RE.test(slug) || !Array.isArray(list)) continue
      const metas: StyleMeta[] = []
      // 片头技能有 141 种风格，上限放到 160（再加风格时记得看一眼）
      for (const entry of list.slice(0, 160)) {
        if (!entry || typeof entry !== 'object') continue
        const { id, name, desc, hint, group, pending, portrait } = entry as Record<string, unknown>
        if (typeof id !== 'string' || !STYLE_RE.test(`${slug}--${id}`)) continue
        metas.push({
          id,
          name: typeof name === 'string' && name.trim() ? name.trim().slice(0, 40) : id,
          ...(typeof desc === 'string' && desc.trim() ? { desc: desc.trim().slice(0, 120) } : {}),
          ...(typeof hint === 'string' && hint.trim() ? { hint: hint.trim().slice(0, 80) } : {}),
          ...(typeof group === 'string' && group.trim() ? { group: group.trim().slice(0, 20) } : {}),
          ...(portrait === true ? { portrait: true } : {}),
          ...(pending === true ? { pending: true } : {})
        })
      }
      out.set(slug, metas)
    }
  } catch (error) {
    mainLog('skillPreview', 'warn', '风格清单 styles.json 读不了，风格名先用 id', { file, error: error instanceof Error ? error.message : String(error) })
  }
  return out
}

function candidates(): string[] {
  const out: string[] = []
  const fromEnv = process.env.KB_OPEN_SKILL_PREVIEW_DIR?.trim()
  if (fromEnv) out.push(fromEnv)
  if (app.isPackaged) out.push(join(process.resourcesPath, ...DIR_PARTS))
  else out.push(join(app.getAppPath(), 'out', 'open-previews'))
  try {
    out.push(join(dirname(resolveLibRoot()), ...DIR_PARTS))
  } catch {
    // 库根解析失败就跳过这一条
  }
  let dir = process.cwd()
  for (let i = 0; i < 6; i += 1) {
    out.push(join(dir, ...DIR_PARTS))
    const parent = dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  return out.filter((item, index) => out.indexOf(item) === index)
}

type Clip = { video: string; poster?: string; bytes: number }

function scan(dir: string): SkillPreviewItem[] {
  let names: string[] = []
  try {
    names = readdirSync(dir)
  } catch {
    return []
  }
  const mains = new Map<string, Clip>()
  const styleClips = new Map<string, Map<string, Clip>>()
  for (const name of names) {
    const match = /^(.+)\.(webm|mp4)$/i.exec(name)
    if (!match) continue
    const base = match[1]
    const styled = STYLE_RE.exec(base)
    if (!styled && !SLUG_RE.test(base)) continue
    const video = join(dir, name)
    const jpg = join(dir, base + '.jpg')
    const webp = join(dir, base + '.webp')
    const poster = match[2].toLowerCase() === 'mp4' && existsSync(webp) ? webp : existsSync(jpg) ? jpg : webp
    let bytes = 0
    try {
      bytes = statSync(video).size
    } catch {
      continue
    }
    const clip: Clip = { video, ...(existsSync(poster) ? { poster } : {}), bytes }
    if (styled) {
      const [, slug, id] = styled
      if (!SLUG_RE.test(slug)) continue
      const byId = styleClips.get(slug) ?? new Map<string, Clip>()
      byId.set(id, clip)
      styleClips.set(slug, byId)
    } else mains.set(base, clip)
  }
  const meta = readStyleMeta(dir)
  const items: SkillPreviewItem[] = []
  for (const slug of new Set([...mains.keys(), ...styleClips.keys()])) {
    const byId = styleClips.get(slug) ?? new Map<string, Clip>()
    const listed = meta.get(slug) ?? []
    // 清单里有的按清单顺序；目录里多出来、清单里没写的排在后面（名字用 id）
    const order = [...listed, ...[...byId.keys()].filter((id) => !listed.some((m) => m.id === id)).sort().map((id) => ({ id, name: id }))]
    // 清单里写了、目录里没有样片的风格也留着（不带 video）：预览窗口里显示占位框，不隐藏
    const styles: SkillPreviewStyle[] = order.map((m) => {
      const clip = byId.get(m.id)
      return clip ? { ...m, ...clip } : { ...m }
    })
    const cover = mains.get(slug) ?? styles.find((s) => s.video)
    if (!cover && !styles.length) continue
    items.push({ slug, ...(cover?.video ? { video: cover.video, bytes: cover.bytes ?? 0 } : {}), ...(cover?.poster ? { poster: cover.poster } : {}), styles })
  }
  // 只在清单里、一段样片都没有的技能（新风格还没做样片）也要出现：卡片上显示占位，点开能看到风格的占位框
  for (const [slug, listed] of meta) {
    if (items.some((it) => it.slug === slug) || !listed.length) continue
    items.push({ slug, styles: listed.map((m) => ({ ...m })) })
  }
  return items.sort((a, b) => a.slug.localeCompare(b.slug))
}

let cached: SkillPreviewList | null = null
let cachedStamp = ''

/** 目录和风格清单的修改时间：重新生成样片（加 / 删文件、改 styles.json）以后不用重启软件就能看到 */
function stampOf(dir: string): string {
  try {
    const manifest = join(dir, STYLES_FILE)
    return `${statSync(dir).mtimeMs}|${existsSync(manifest) ? statSync(manifest).mtimeMs : 0}`
  } catch {
    return ''
  }
}

export function listSkillPreviews(): SkillPreviewList {
  if (cached && cached.dir && existsSync(cached.dir) && stampOf(cached.dir) === cachedStamp) return cached
  const looked = candidates()
  for (const dir of looked) {
    if (!existsSync(dir)) continue
    const items = scan(dir)
    if (!items.length) continue
    registerMediaRoot(dir)
    let credits: string | undefined
    try {
      const file = join(dir, CREDITS_FILE)
      if (existsSync(file)) credits = readFileSync(file, 'utf8').slice(0, 4000)
    } catch {
      credits = undefined
    }
    cached = { dir, items, ...(credits ? { credits } : {}), looked }
    cachedStamp = stampOf(dir)
    mainLog('skillPreview', 'info', '技能预览视频目录', { dir, 个数: items.length, 风格段数: items.reduce((n, item) => n + item.styles.filter((s) => s.video).length, 0), 没样片的风格: items.reduce((n, item) => n + item.styles.filter((s) => !s.video).length, 0) })
    return cached
  }
  mainLog('skillPreview', 'warn', '没找到技能预览视频，效果预览页只能显示占位', { 找过: looked })
  return { dir: null, items: [], looked }
}
