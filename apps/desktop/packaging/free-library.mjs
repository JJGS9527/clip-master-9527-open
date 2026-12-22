/**
 * 无版权音乐 / 无版权音效打包。便携版带精选音乐，音效使用独立的完整 ZIP。
 * - stageFreeLibrary：打包前按清单挑出安装包要带的那部分，暂存到 out/<名>（stage-free-music.mjs / stage-free-sfx.mjs 调）；
 * - packFreeLibrary：打完整库的 zip（pack-free-music.mjs / pack-free-sfx.mjs 调）。
 *
 * 为什么只带一部分：完整曲库 5,224 首约 13.7 GB、完整音效库 5,000 个约 620 MB，连同程序一起超过 NSIS 安装包 2 GB 的上限
 * （2026-12-05：程序 7z 1.9 GB + 技能预览视频 0.2 GB 就到 2.1 GB，makensis 报 error mmapping datablock）。
 * 用户解压完整库后软件优先读完整的（找法见 main/freeLibrary.ts）。
 *
 * 暂存的内容：
 * - 清单里的文件，保持「分类文件夹/文件名」的结构（和库同盘时硬链接，不占空间；不同盘就复制）；
 * - catalog.json：只留这些文件和它们所在的分类（分类个数重算），另加 `subset`（带了几个、完整库几个多大），
 *   软件据此提示还有完整库可装；
 * - LICENSES.md：只留这些文件的授权行（一个没带的那一批整段去掉）。清单里的文件查不到授权行就让打包失败；
 * - README.md：随包这部分的说明和分类表。
 */
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, linkSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const PRODUCT = '剪辑高手9527开源版'
const STAGE_MARK = '.kb-free-library-stage'
const AUDIO = new Set(['.ogg', '.mp3', '.m4a', '.wav', '.flac', '.opus', '.aac'])
export const appDir = join(dirname(fileURLToPath(import.meta.url)), '..')

/** 两个库的叫法、目录、清单、环境变量。文字和软件里的按钮、菜单要对得上（renderer/src/components/FreeLibraryFull.tsx） */
export const LIBRARIES = {
  music: {
    id: 'music',
    dirName: '无版权音乐',
    packTitle: '无版权音乐完整曲库',
    catalogKey: 'tracks',
    noun: '曲库',
    pack: '曲库包',
    unit: '首',
    countSuffix: '',
    item: '曲子',
    perItem: '逐首',
    countHeader: '曲目数',
    aiUse: 'AI 配乐',
    exampleDir: `D:\\${PRODUCT}曲库`,
    listFile: 'free-music-bundled.json',
    outName: 'free-music',
    stageName: 'free-music-full',
    zipName: (n) => `${PRODUCT}-无版权音乐曲库-${n}首.zip`,
    env: { src: 'KB_FREE_MUSIC_SRC', list: 'KB_FREE_MUSIC_LIST', budget: 'KB_FREE_MUSIC_BUDGET_MB', packOut: 'KB_FREE_MUSIC_PACK_OUT', packStage: 'KB_FREE_MUSIC_PACK_STAGE' },
    defaultBudgetMb: 900,
    showMinutes: true
  },
  sfx: {
    id: 'sfx',
    dirName: '无版权音效',
    packTitle: '无版权音效完整库',
    catalogKey: 'sounds',
    noun: '音效库',
    pack: '音效包',
    unit: '个',
    countSuffix: '音效',
    item: '音效',
    perItem: '每个音效',
    countHeader: '个数',
    aiUse: 'AI 配音效',
    exampleDir: `D:\\${PRODUCT}音效库`,
    listFile: 'free-sfx-bundled.json',
    outName: 'free-sfx',
    stageName: 'free-sfx-full',
    zipName: (n) => `${PRODUCT}-无版权音效库-${n}个.zip`,
    env: { src: 'KB_FREE_SFX_SRC', list: 'KB_FREE_SFX_LIST', budget: 'KB_FREE_SFX_BUDGET_MB', packOut: 'KB_FREE_SFX_PACK_OUT', packStage: 'KB_FREE_SFX_PACK_STAGE' },
    defaultBudgetMb: 120,
    showMinutes: false
  }
}

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
const norm = (rel) => String(rel).replace(/\\/g, '/').trim()
const mb = (bytes) => (bytes / 1048576).toFixed(1)
const gb = (bytes) => (bytes / 1073741824).toFixed(1)
/** 1 GB 以上写 GB，以下写 MB（和软件里的提示一样） */
const sizeText = (bytes) => (bytes >= 1073741824 ? `${gb(bytes)} GB` : `${Math.round(bytes / 1048576)} MB`)

/** 库目录（环境变量可改，默认工程里的 素材\<目录名>） */
export function librarySource(lib) {
  return resolve(process.env[lib.env.src]?.trim() || join(appDir, '..', '..', '..', '素材', lib.dirName))
}

function failer(tag) {
  return (message) => {
    console.error(`${tag} ${message}`)
    process.exit(1)
  }
}

/** 授权清单只留 picked 里那些文件的行：按标题分段，一行都没留下的那一批整段去掉（最前面的总标题段保留） */
function filterLicenses(text, picked, topNote) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  const blocks = []
  let block = []
  for (const line of lines) {
    if (/^#{1,6}\s/.test(line) && block.length) {
      blocks.push(block)
      block = []
    }
    block.push(line)
  }
  if (block.length) blocks.push(block)
  const isSep = (line) => /^\|\s*:?-{3,}/.test(line)
  const found = new Set()
  const kept = []
  blocks.forEach((blockLines, index) => {
    let hasTable = false
    let rows = 0
    const next = []
    blockLines.forEach((line, at) => {
      if (!line.startsWith('|')) {
        next.push(line)
        return
      }
      hasTable = true
      // 表头（下一行是分隔线）和分隔线照留
      if (isSep(line) || isSep(blockLines[at + 1] ?? '')) {
        next.push(line)
        return
      }
      const cell = (line.split('|')[1] ?? '').trim()
      if (!picked.has(cell)) return
      next.push(line)
      found.add(cell)
      rows += 1
    })
    if (hasTable && !rows && index > 0) return
    kept.push(next)
  })
  const first = kept[0] ?? []
  if (first[0]?.startsWith('# ')) first.splice(1, 0, '', topNote)
  return { text: kept.flat().join('\n').replace(/\n{3,}/g, '\n\n'), missing: [...picked].filter((rel) => !found.has(rel)) }
}

/** 打包前按清单挑出安装包要带的那部分，暂存到 out/<outName> */
export function stageFreeLibrary(libId) {
  const lib = LIBRARIES[libId]
  const TAG = `[stage-free-${libId}]`
  const fail = failer(TAG)
  const outRoot = join(appDir, 'out')
  const out = join(outRoot, lib.outName)
  const src = librarySource(lib)
  const listFile = resolve(process.env[lib.env.list]?.trim() || join(appDir, 'packaging', lib.listFile))
  const budgetMb = Number(process.env[lib.env.budget]?.trim() || lib.defaultBudgetMb)
  const u = (n) => `${n} ${lib.unit}${lib.countSuffix}`

  if (!Number.isFinite(budgetMb) || budgetMb <= 0) fail(`${lib.env.budget} 不是正数：${process.env[lib.env.budget]}`)
  if (!existsSync(join(src, 'catalog.json'))) fail(`没找到${lib.dirName}${lib.noun}（要有 catalog.json）：${src}\n  设 ${lib.env.src} 指到${lib.noun}目录`)
  if (!existsSync(listFile)) fail(`没找到随包清单：${listFile}`)

  const catalog = readJson(join(src, 'catalog.json'))
  const entries = catalog[lib.catalogKey]
  if (!Array.isArray(entries)) fail(`catalog.json 里没有 ${lib.catalogKey}：${join(src, 'catalog.json')}`)
  const listDoc = readJson(listFile)
  const listed = Array.isArray(listDoc) ? listDoc : listDoc.files
  if (!Array.isArray(listed) || !listed.length) fail(`随包清单是空的（要有 files 数组）：${listFile}`)

  // ---- 核对清单：路径格式、在库里、在 catalog.json 里、没重复 ----
  const byFile = new Map(entries.map((entry) => [norm(entry.file), entry]))
  const files = []
  const problems = []
  const seen = new Set()
  for (const item of listed) {
    const rel = norm(item)
    const parts = rel.split('/')
    if (!rel || isAbsolute(rel) || parts.length !== 2 || parts.some((part) => !part || part === '.' || part === '..')) {
      problems.push(`路径要写成「分类文件夹/文件名」：${item}`)
      continue
    }
    if (parts[0].startsWith('_') || parts[0].startsWith('.')) {
      problems.push(`「${parts[0]}」不是分类文件夹（_ / . 开头的软件不读）：${rel}`)
      continue
    }
    if (seen.has(rel.toLowerCase())) {
      problems.push(`重复：${rel}`)
      continue
    }
    seen.add(rel.toLowerCase())
    const full = join(src, ...parts)
    if (!existsSync(full)) problems.push(`${lib.noun}里没有这个文件：${rel}`)
    else if (!byFile.has(rel)) problems.push(`catalog.json 里没有这个：${rel}`)
    else files.push({ rel, full, bytes: statSync(full).size })
  }
  if (problems.length) fail(`随包清单有 ${problems.length} 处不对（${listFile}）：\n  ${problems.slice(0, 20).join('\n  ')}`)

  const bytes = files.reduce((sum, file) => sum + file.bytes, 0)
  if (bytes > budgetMb * 1048576) {
    fail(`随包${lib.item}共 ${mb(bytes)} MB，超过上限 ${budgetMb} MB：安装包会超过 NSIS 的 2 GB。少带一些，或者设 ${lib.env.budget} 调上限`)
  }

  // 完整库有多少个、多大（catalog.json 里登记了、文件也在的）
  let total = 0
  let totalBytes = 0
  for (const entry of entries) {
    const full = join(src, ...norm(entry.file).split('/'))
    if (!existsSync(full)) continue
    total += 1
    totalBytes += statSync(full).size
  }

  // ---- 授权清单：只留随带文件的行 ----
  const picked = new Set(files.map((file) => file.rel))
  const licenseFile = join(src, 'LICENSES.md')
  if (!existsSync(licenseFile)) fail(`${lib.noun}里没有 LICENSES.md（${lib.perItem}的授权要随包带）：${licenseFile}`)
  const licenses = filterLicenses(
    readFileSync(licenseFile, 'utf8'),
    picked,
    `> 这是安装包随带的 ${u(files.length)}的授权清单。完整${lib.noun} ${total.toLocaleString('en-US')} ${lib.unit}的授权清单在${lib.pack}里。`
  )
  if (licenses.missing.length) {
    fail(`这些${lib.item}在 LICENSES.md 里查不到授权行，不能随包分发：\n  ${licenses.missing.slice(0, 20).join('\n  ')}`)
  }

  // ---- 暂存 ----
  if (relative(outRoot, out).startsWith('..') || resolve(out) === resolve(outRoot)) fail(`暂存目录不在 out 下面：${out}`)
  rmSync(out, { recursive: true, force: true })
  mkdirSync(out, { recursive: true })
  let linked = 0
  let copied = 0
  for (const file of files) {
    const target = join(out, ...file.rel.split('/'))
    mkdirSync(dirname(target), { recursive: true })
    try {
      linkSync(file.full, target)
      linked += 1
    } catch {
      copyFileSync(file.full, target)
      copied += 1
    }
  }

  const counts = new Map()
  for (const file of files) {
    const category = file.rel.split('/')[0]
    counts.set(category, (counts.get(category) ?? 0) + 1)
  }
  const knownCategories = Array.isArray(catalog.categories) ? catalog.categories : []
  const categories = [
    ...knownCategories.filter((item) => counts.has(item?.name)).map((item) => ({ ...item, count: counts.get(item.name) })),
    ...[...counts.keys()].filter((name) => !knownCategories.some((item) => item?.name === name)).map((name) => ({ name, count: counts.get(name) }))
  ]
  const kept = entries.filter((entry) => picked.has(norm(entry.file)))
  const subset = {
    included: kept.length,
    total,
    totalBytes,
    note: `安装包只带了这 ${u(kept.length)}；完整${lib.noun} ${total} ${lib.unit}另有${lib.pack}（packaging/pack-free-${libId}.mjs 打的），解压后软件优先读完整${lib.noun}。`
  }
  writeFileSync(join(out, 'catalog.json'), JSON.stringify({ ...catalog, subset, categories, [lib.catalogKey]: kept }, null, 2) + '\n', 'utf8')
  writeFileSync(join(out, 'LICENSES.md'), licenses.text.trimEnd() + '\n', 'utf8')

  const minutes = Math.round(kept.reduce((sum, entry) => sum + (Number(entry.duration) || 0), 0) / 60)
  const readme = [
    `# ${lib.dirName}（安装包随带的部分）`,
    '',
    `安装包带了 ${u(kept.length)}（${categories.length} 个分类，${lib.showMinutes ? `约 ${minutes} 分钟、` : ''}${mb(bytes)} MB），全部 CC0，可商用、不用署名。`,
    `完整${lib.noun} ${total.toLocaleString('en-US')} ${lib.unit}（约 ${sizeText(totalBytes)}）另有${lib.pack}。装法：`,
    '',
    `- 解压到任意盘，在软件的音效窗口「${lib.dirName}」页点「完整${lib.noun}…」→「选择${lib.noun}文件夹…」，选解压出来的「${lib.dirName}」文件夹；`,
    `- 或者解压到 开源版用户数据目录（得到 …\用户数据\素材\\${lib.dirName}），软件自己会找到。`,
    '',
    `${lib.perItem}的来源和许可见 LICENSES.md。`,
    '',
    `| 分类 | ${lib.countHeader} | 用途 |`,
    '| --- | ---: | --- |',
    ...categories.map((item) => `| ${item.name} | ${item.count} | ${item.use ?? ''} |`),
    ''
  ].join('\n')
  writeFileSync(join(out, 'README.md'), readme, 'utf8')

  console.log(
    `${TAG} 随包 ${u(kept.length)}（${categories.length} 类，${lib.showMinutes ? `${minutes} 分钟，` : ''}${mb(bytes)} MB / 上限 ${budgetMb} MB；硬链接 ${linked}、复制 ${copied}）；` +
    `完整${lib.noun} ${total} ${lib.unit} ${sizeText(totalBytes)} 另打${lib.pack} → ${out}`
  )
}

function find7za(fail) {
  const fromEnv = process.env.KB_7ZA?.trim()
  if (fromEnv) return existsSync(fromEnv) ? fromEnv : fail(`KB_7ZA 指的文件不存在：${fromEnv}`)
  const found = []
  // electron-builder 26 起自己下载 7-Zip 到缓存目录：%LOCALAPPDATA%\electron-builder\Cache\7zip@<版本>\<平台>\bin\7za.exe
  const cache = process.env.ELECTRON_BUILDER_CACHE?.trim() || (process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'electron-builder', 'Cache') : '')
  if (cache && existsSync(cache)) {
    for (const pkg of readdirSync(cache).filter((name) => name.startsWith('7zip@')).sort().reverse()) {
      for (const platform of readdirSync(join(cache, pkg)).filter((name) => name.startsWith('7zip-win-x64'))) {
        found.push(join(cache, pkg, platform, 'bin', '7za.exe'))
      }
    }
  }
  try {
    found.push(createRequire(join(appDir, 'package.json'))('7zip-bin').path7za)
  } catch {
    // 新版 electron-builder 不再装 7zip-bin
  }
  if (process.env.ProgramFiles) found.push(join(process.env.ProgramFiles, '7-Zip', '7z.exe'))
  const hit = found.find((path) => path && existsSync(path))
  if (hit) return hit
  const onPath = spawnSync('where', ['7z'], { encoding: 'utf8' })
  if (onPath.status === 0) return onPath.stdout.split(/\r?\n/)[0].trim()
  return fail('找不到 7-Zip：先跑一次 npm run dist（electron-builder 会下载一份），或者装 7-Zip，或者设 KB_7ZA')
}

/**
 * 打完整库的 zip：里面是 `素材/<目录名>/…`（catalog.json、LICENSES.md、README.md 和各分类文件夹）加一份「怎么装.txt」，
 * 不带 `_原始包`、`_工具` 这类 `_` / `.` 开头的东西。
 *
 * 用 7-Zip 打仅存储（-mx0）的 zip：文件本身是 ogg / mp3 / m4a，再压缩也小不了多少；文件名按 UTF-8 写（-mcu=on），
 * 中文 / 俄文文件名换台电脑解压不乱码；超过 4 GB 7-Zip 自动用 Zip64。
 * 先在暂存目录里用硬链接摆好结构（不复制），暂存目录要和库同盘。打完用 `7za t` 整包校验，文件数对不上就算失败。
 */
export function packFreeLibrary(libId, { portableVersion, destination, staging } = {}) {
  const lib = LIBRARIES[libId]
  const TAG = `[pack-free-${libId}]`
  const fail = failer(TAG)
  const src = librarySource(lib)
  const outDir = resolve(destination || process.env[lib.env.packOut]?.trim() || join(appDir, 'release'))
  const stage = resolve(staging || process.env[lib.env.packStage]?.trim() || join(appDir, 'out', lib.stageName))
  const bundledList = join(appDir, 'packaging', lib.listFile)
  const skip = (name) => name.startsWith('_') || name.startsWith('.')

  // ---- 库里要打包的文件：顶层的说明文件 + 各分类文件夹（_ / . 开头的不要） ----
  if (!existsSync(join(src, 'catalog.json'))) fail(`没找到${lib.dirName}${lib.noun}（要有 catalog.json）：${src}\n  设 ${lib.env.src} 指到${lib.noun}目录`)
  const catalog = readJson(join(src, 'catalog.json'))
  const files = []
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (skip(entry.name)) continue
      const full = join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.isFile()) files.push({ rel: relative(src, full).split(sep).join('/'), full, bytes: statSync(full).size })
    }
  }
  walk(src)
  const audio = files.filter((file) => AUDIO.has(extname(file.rel).toLowerCase()))
  const onDisk = new Set(audio.map((file) => file.rel))
  const entries = Array.isArray(catalog[lib.catalogKey]) ? catalog[lib.catalogKey] : []
  const missing = entries.map((entry) => norm(entry.file)).filter((rel) => !onDisk.has(rel))
  if (missing.length) fail(`catalog.json 里有 ${missing.length} 个在${lib.noun}里找不到（先修好再打包）：\n  ${missing.slice(0, 20).join('\n  ')}`)
  const unlisted = audio.length - entries.length
  if (unlisted > 0) console.warn(`${TAG} 有 ${unlisted} 个音频文件没登记在 catalog.json 里（照样打进去，软件里没有时长等信息）`)
  for (const name of ['LICENSES.md', 'README.md']) if (!existsSync(join(src, name))) fail(`${lib.noun}里没有 ${name}：${src}`)
  if (portableVersion) {
    if (libId !== 'sfx' || !/^\d+\.\d+\.\d+$/.test(portableVersion)) fail('便携版音效包版本号无效')
    const indexed = new Set(entries.map(item => norm(item.file)))
    if (indexed.size !== entries.length || indexed.size !== audio.length || indexed.size < 5000 ||
        catalog.subset || entries.some(item => item.license !== 'CC0 1.0')) fail('需要完整的 CC0 音效库，清单与音频必须一一对应')
    const docs = new Set(['catalog.json', 'LICENSES.md', 'README.md'])
    for (const file of files) {
      if (docs.has(file.rel)) continue
      if (!indexed.has(file.rel) || !/^[^/]+\/[^/]+\.ogg$/i.test(file.rel) || !file.bytes) fail('音效包包含非预期文件或空音效：' + file.rel)
    }
    const licenses = filterLicenses(readFileSync(join(src, 'LICENSES.md'), 'utf8'), indexed, '')
    if (licenses.missing.length) fail('缺少授权行：' + licenses.missing.slice(0, 10).join('、'))
  }
  const totalBytes = files.reduce((sum, file) => sum + file.bytes, 0)
  const categories = new Set(audio.map((file) => file.rel.split('/')[0]))
  let bundledCount = 0
  try {
    bundledCount = readJson(bundledList).files.length
  } catch {
    // 没有随包清单：说明里不提随包几个
  }

  // ---- 暂存：硬链接摆出 素材/<目录名>/… ----
  const within = (outer, inner) => {
    const rel = relative(outer, inner)
    return rel === '' || (!rel.startsWith('..') && !/^[a-z]:/i.test(rel))
  }
  if (within(src, stage) || within(stage, src)) fail(`暂存目录不能和${lib.noun}互相包含：暂存 ${stage}，${lib.noun} ${src}`)
  if (within(src, outDir)) fail(`${lib.pack}不能放进${lib.noun}里面：${outDir}`)
  if (existsSync(stage) && readdirSync(stage).length && !existsSync(join(stage, STAGE_MARK))) {
    fail(`暂存目录不是空的，也不是这个脚本建的，不敢清：${stage}`)
  }
  rmSync(stage, { recursive: true, force: true })
  mkdirSync(stage, { recursive: true })
  writeFileSync(join(stage, STAGE_MARK), `打${lib.dirName}${lib.pack}的暂存目录（packaging/free-library.mjs 建的，里面全是硬链接），可以删\n`, 'utf8')
  const root = join(stage, '素材', lib.dirName)
  for (const file of files) {
    const target = join(root, ...file.rel.split('/'))
    mkdirSync(dirname(target), { recursive: true })
    try {
      linkSync(file.full, target)
    } catch (error) {
      rmSync(stage, { recursive: true, force: true })
      fail(`硬链接失败（${error.code ?? error.message}）：暂存目录要和${lib.noun}在同一个盘。设 ${lib.env.packStage} 指到${lib.noun}那个盘上的空文件夹\n  ${file.full}`)
    }
  }
  const howto = (portableVersion ? [
    `${PRODUCT} ${portableVersion} · ${lib.packTitle}`, '',
    `共 ${audio.length} 个音效，${categories.size} 个分类。每条的来源和许可见 素材\\无版权音效\\LICENSES.md。`, '',
    '将便携版 ZIP、音效 ZIP 和一键解压脚本放在同一目录，双击脚本即可一起解压。',
    '也可将两个 ZIP 解压到同一空文件夹，让“素材”与 ClipMaster9527Open.exe 并列。',
    '启动程序后打开“音效 → 无版权音效”，软件会自动识别。搬动时保留整个便携版文件夹。'
  ] : [
    `${PRODUCT} · ${lib.packTitle}`,
    '',
    `共 ${audio.length.toLocaleString('en-US')} ${lib.unit}、${categories.size} 个分类，约 ${sizeText(totalBytes)}，全部 CC0：可商用、不用署名。`,
    `${lib.perItem}的来源和许可见 素材\\${lib.dirName}\\LICENSES.md。`,
    bundledCount
      ? `安装包只带了其中 ${bundledCount} ${lib.unit}；装上这个${lib.noun}后，软件「音效」窗口的「${lib.dirName}」页和 ${lib.aiUse}都能用全部${lib.item}。`
      : '',
    '',
    '装法一（推荐，放哪个盘都行）',
    `1. 把这个压缩包解压到空间够的地方（要约 ${Math.ceil(totalBytes / 1073741824)} GB），例如 ${lib.exampleDir}。`,
    `2. 打开${PRODUCT} →「音效」窗口 →「${lib.dirName}」页，点右上「完整${lib.noun}…」→「选择${lib.noun}文件夹…」，`,
    `   选解压出来的「${lib.dirName}」文件夹（选它上面一层也行）。`,
    '',
    '装法二（C 盘空间够时）',
    `1. 在软件里点「完整${lib.noun}…」→「打开默认解压位置」（就是 开源版用户数据目录）。`,
    `2. 把压缩包解压到这个文件夹，得到 …\用户数据\素材\\${lib.dirName}。`,
    `3. 回到软件点「完整${lib.noun}…」→「重新查找${lib.noun}」。`,
    '',
    `升级、重装软件都不会删掉${lib.noun}。不想要了直接删掉解压出来的文件夹；用装法一的，再点「完整${lib.noun}…」→「改回默认位置」。`,
    ''
  ])
    .filter((line, index, all) => line !== '' || all[index - 1] !== '')
    .join('\r\n')
  writeFileSync(join(stage, '怎么装.txt'), '\uFEFF' + howto, 'utf8')

  // ---- 打包 + 校验 ----
  const sevenZip = find7za(fail)
  mkdirSync(outDir, { recursive: true })
  const name = lib.zipName(audio.length)
  const zip = join(outDir, portableVersion ? name.replace(/\.zip$/, '-' + portableVersion + '.zip') : name)
  if (existsSync(zip)) unlinkSync(zip)
  const expected = files.length + 1
  console.log(`${TAG} ${audio.length} ${lib.unit}（${categories.size} 类，${sizeText(totalBytes)}，连说明共 ${expected} 个文件）→ ${zip}`)
  console.log(`${TAG} 7-Zip：${sevenZip}`)
  const started = Date.now()
  const packed = spawnSync(sevenZip, ['a', '-tzip', '-mx=0', '-mcu=on', '-bso0', '-bsp1', zip, '素材', '怎么装.txt'], { cwd: stage, stdio: 'inherit' })
  if (packed.status !== 0) {
    if (existsSync(zip)) unlinkSync(zip)
    fail(`7-Zip 打包失败（退出码 ${packed.status ?? packed.error?.message}）`)
  }
  const tested = spawnSync(sevenZip, ['t', zip], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  const fileCount = Number(/^Files:\s*(\d+)/m.exec(tested.stdout ?? '')?.[1] ?? NaN)
  if (tested.status !== 0 || !/Everything is Ok/.test(tested.stdout ?? '') || fileCount !== expected) {
    fail(`${lib.pack}校验没通过（7za t 退出码 ${tested.status}，文件 ${fileCount} / 应有 ${expected}）：\n${(tested.stdout ?? '').slice(-2000)}${tested.stderr ?? ''}`)
  }
  rmSync(stage, { recursive: true, force: true })
  console.log(`${TAG} 打好了：${zip}（${sizeText(statSync(zip).size)}，${fileCount} 个文件，7za t 校验通过，用时 ${Math.round((Date.now() - started) / 1000)} 秒）`)
  return { zip, count: audio.length, categories: categories.size, files: fileCount }
}
