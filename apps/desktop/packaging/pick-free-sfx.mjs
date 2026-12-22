/**
 * 生成安装包随带的无版权音效清单 packaging/free-sfx-bundled.json（stage-free-sfx.mjs 按它挑）。
 *
 * 完整音效库 5,000 个约 620 MB，连同曲子和程序会超过 NSIS 安装包 2 GB 的上限，所以安装包只带一部分，
 * 完整的另打音效包（pack-free-sfx.mjs）。随包这部分 =
 * 1. 首批来源包（Kenney、OpenGameArt、Qvantor、Barty-Bart 整理的 Freesound、12-01 补类的 Freesound）：22 个分类都有；
 * 2. 12-03 第一版正式安装包里已经有的两批（freesound_cc0_20261203、freesound_cc0_20261203b），老用户工程里用过的升级后还在；
 * 3. AI 配音效按声音挑的内置 id（shared/sfxChannel.ts 的 SFX_VARIANT_IDS）：前两项里一个都对不上的，从完整库里补最多 3 个对得上的
 *    （对法和 renderer/src/lib/sfxChannel.ts 的 channelRoleFiles 一样：同一分类里，相对路径 + 名称含其中一个词）。
 * 改了 sfxChannel.ts 的声音词、或者音效库加了新批次以后重跑一遍。
 *
 * 用法（在 apps/desktop 下）：node packaging/pick-free-sfx.mjs        写清单
 *                            node packaging/pick-free-sfx.mjs --check  只核对现有清单，有对不上的声音就退出码 1
 * 环境变量 KB_FREE_SFX_SRC：音效库目录，默认工程里的 素材\无版权音效。
 */
import { transformSync } from 'esbuild'
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { appDir, LIBRARIES, librarySource } from './free-library.mjs'

const TAG = '[pick-free-sfx]'
const FIRST_PACKS = [
  'kenney_casino-audio',
  'kenney_impact-sounds',
  'kenney_interface-sounds',
  'kenney_rpg-audio',
  'kenney_sci-fi-sounds',
  'kenney_ui-audio',
  'oga_swishes',
  'oga_swoshes',
  'qvantor',
  'freesound-via-barty-bart',
  'freesound_cc0'
]
/** 12-03 第一版正式安装包（681 个）里比首批多出来的两批 */
const RELEASED_PACKS = ['freesound_cc0_20261203', 'freesound_cc0_20261203b']
const PER_ID = 3

const lib = LIBRARIES.sfx
const src = librarySource(lib)
const listFile = join(appDir, 'packaging', lib.listFile)
const check = process.argv.includes('--check')

// shared/sfxChannel.ts 是纯函数、不 import 任何东西，直接转成 JS 用
const work = mkdtempSync(join(tmpdir(), 'kb-pick-free-sfx-'))
const compiled = join(work, 'sfxChannel.mjs')
writeFileSync(compiled, transformSync(readFileSync(join(appDir, 'src', 'shared', 'sfxChannel.ts'), 'utf8'), { loader: 'ts', format: 'esm' }).code, 'utf8')
const { SFX_ROLES, SFX_VARIANT_IDS, builtinRoleOfId, builtinVariantWords, requiresSfxVariant } = await import(pathToFileURL(compiled).href)
rmSync(work, { recursive: true, force: true })

const catalog = JSON.parse(readFileSync(join(src, 'catalog.json'), 'utf8').replace(/^\uFEFF/, ''))
const sounds = catalog.sounds.map((s) => ({ ...s, file: String(s.file).replace(/\\/g, '/') }))
const order = new Map(sounds.map((s, i) => [s.file, i]))

/**
 * 这个 id 在完整库里对得上的文件（同一分类里，相对路径 + 名称含其中一个词），按文件名排。
 * 有几个 id 的分类要看内置音效自己的分类（builtinRoleOfId 第二个参数，这里拿不到）：那就在所有分类里找。
 */
function matchesFor(id) {
  const role = builtinRoleOfId(id)
  const label = SFX_ROLES.find((item) => item.id === role)?.label
  const words = builtinVariantWords(id)
  if (!words.length) return { role, label, words, files: [] }
  const files = sounds
    .filter((s) => (!label || s.category === label) && words.some((word) => `${s.file} ${s.name ?? ''}`.toLowerCase().includes(word)))
    .map((s) => s.file)
    .sort((a, b) => a.localeCompare(b))
  return { role, label: label ?? '任意分类', words, files }
}

const base = new Set(sounds.filter((s) => FIRST_PACKS.includes(s.pack) || RELEASED_PACKS.includes(s.pack)).map((s) => s.file))
const chosen = check ? new Set(JSON.parse(readFileSync(listFile, 'utf8')).files) : new Set(base)
const report = []
let uncovered = 0
for (const id of SFX_VARIANT_IDS) {
  const m = matchesFor(id)
  const inSet = m.files.filter((file) => chosen.has(file))
  if (inSet.length) continue
  if (!m.files.length) {
    report.push(`${id}（${m.label ?? '没有分类'}）：完整库里也没有对得上「${m.words.join(' / ')}」的${requiresSfxVariant(id) ? '，这个声音会报缺口' : '，在整类里挑'}`)
    continue
  }
  if (check) {
    uncovered += 1
    report.push(`${id}（${m.label}）：清单里没有对得上「${m.words.join(' / ')}」的（完整库里有 ${m.files.length} 个）`)
    continue
  }
  const add = m.files.slice(0, PER_ID)
  for (const file of add) chosen.add(file)
  report.push(`${id}（${m.label}）：补 ${add.length} 个 ${add.join('、')}`)
}

const files = [...chosen].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0))
let bytes = 0
for (const file of files) bytes += statSync(join(src, ...file.split('/'))).size
const categories = new Set(files.map((file) => file.split('/')[0]))
for (const line of report) console.log(`${TAG} ${line}`)

if (check) {
  console.log(`${TAG} 清单 ${files.length} 个（${categories.size} 类，${(bytes / 1048576).toFixed(1)} MB），没覆盖的声音 ${uncovered} 个`)
  process.exit(uncovered ? 1 : 0)
}

const doc = {
  说明: [
    '安装包随带的无版权音效：packaging/stage-free-sfx.mjs 按这份清单从 素材/无版权音效 挑出来暂存到 out/free-sfx，再由 electron-builder 带进 resources/素材/无版权音效。',
    `这份清单由 packaging/pick-free-sfx.mjs 生成：首批来源包 + 12-03 第一版正式安装包里已有的两批 + AI 配音效按声音挑时要用、前面没有的（每个声音最多补 ${PER_ID} 个）。共 ${files.length} 个，${categories.size} 个分类，约 ${(bytes / 1048576).toFixed(1)} MB。`,
    '完整音效库另打音效包：packaging/pack-free-sfx.mjs。改了 shared/sfxChannel.ts 的声音词、或者音效库加了新批次以后重跑 pick-free-sfx.mjs。清单总大小超过 KB_FREE_SFX_BUDGET_MB（默认 120）时打包失败。'
  ],
  packs: [...FIRST_PACKS, ...RELEASED_PACKS],
  files
}
writeFileSync(listFile, JSON.stringify(doc, null, 2) + '\n', 'utf8')
console.log(`${TAG} 写好 ${listFile}：${files.length} 个（首批和已发布的 ${base.size} 个 + 补 ${files.length - base.size} 个），${categories.size} 类，${(bytes / 1048576).toFixed(1)} MB`)
