/**
 * MG 场景自动体检（纯 TS：不碰 DOM、不引 node 模块，渲染进程的工具层和命令行自检台 tmp-audit/mg-examples.cjs 共用）。
 *
 * - lintMgHtml：保存前的静态检查——代码里一眼就能看出来的错：联网地址、不存在的库 / 工具包、库文件路径不对、
 *   GSAP 时间线没登记、CSS transform 和 GSAP 打架、顶层变量撞了浏览器保留名 / 重复声明、d3 投影没 fit。
 * - reviewMgFrames：抽帧结果（渲染进程的像素统计 stats + 运行时 __mg.audit() 的 DOM 自检 + 控制台 + MGStudio 分镜报告）
 *   整理成「画面检查」：一行一条，说清楚哪一张、什么问题、怎么改。能力弱的模型只看图常常看不出「地图根本没画出来」，
 *   这里用程序查出来的事实直接告诉它。
 *
 * 规矩：宁可漏报，不要误报（误报会让模型去改本来没问题的代码）。阈值在内置示例上调过：好示例不出（或只出确实成立的）提醒。
 */
import type { MgAuditFinding, MgFrameAudit, MgFrameStat, MgLibraryName, MgRuntimeError, MgSceneInfo } from './mgScene'

// ---------------------------------------------------------------------------
// 静态检查
// ---------------------------------------------------------------------------

export type MgLintIssue = { code: string; level: 'error' | 'warn'; message: string; fix: string }
export type MgLintOptions = { libs: readonly string[]; kits: readonly string[] }

/** 每个库的入口文件（和 main/mgScene.ts 的 MG_LIBRARIES.entry 一致）：给「换成本地库」「路径不对」的改法用 */
const LIB_ENTRY: Record<MgLibraryName, string> = {
  gsap: 'dist/gsap.min.js',
  three: 'build/three.module.js',
  anime: 'dist/bundles/anime.umd.min.js',
  d3: 'dist/d3.min.js',
  echarts: 'dist/echarts.min.js',
  topojson: 'dist/topojson-client.min.js',
  'world-atlas': 'countries-110m.json',
  lottie: 'build/player/lottie.min.js',
  matter: 'build/matter.min.js',
  rough: 'bundled/rough.js',
  'rough-notation': 'lib/rough-notation.iife.js',
  katex: 'dist/katex.min.js',
  mathjax: 'es5/tex-svg-full.js',
  hanzi: 'dist/hanzi-writer.min.js',
  'hanzi-data': '阿.json',
  xkcd: 'dist/chart.xkcd.min.js',
  icons: 'icons.json',
  dagre: 'dist/dagre.min.js',
  'd3-geo-projection': 'dist/d3-geo-projection.min.js',
  'topojson-server': 'dist/topojson-server.min.js',
  'polygon-clipping': 'dist/polygon-clipping.umd.min.js',
  hljs: 'highlight.min.js',
  opentype: 'dist/opentype.mjs',
  'simplex-noise': 'dist/esm/simplex-noise.js'
}
/** 普通 <script src> 只能用打包好的 UMD 版：这些库的 UMD 版都在入口文件所在的目录里（包根目录下的是 ES 模块源码） */
const UMD_DIR_LIBS: MgLibraryName[] = [
  'gsap', 'anime', 'd3', 'echarts', 'topojson', 'lottie', 'matter', 'rough', 'rough-notation', 'katex', 'mathjax', 'hanzi', 'xkcd', 'dagre',
  'd3-geo-projection', 'topojson-server', 'polygon-clipping'
]
/** npm 包名 / 常见叫法 → 本地库名（弱一些的模型常照 CDN 的包名写） */
const LIB_ALIAS: Record<string, string> = {
  animejs: 'anime', 'anime.js': 'anime', 'topojson-client': 'topojson', 'lottie-web': 'lottie', bodymovin: 'lottie', 'matter-js': 'matter',
  roughjs: 'rough', 'rough.js': 'rough', 'hanzi-writer': 'hanzi', 'hanzi-writer-data': 'hanzi-data', 'chart.xkcd': 'xkcd', 'chart-xkcd': 'xkcd',
  tabler: 'icons', 'tabler-icons': 'icons', '@tabler': 'icons', 'highlight.js': 'hljs', highlightjs: 'hljs', highlight: 'hljs', '@highlightjs': 'hljs',
  dagrejs: 'dagre', '@dagrejs': 'dagre', 'three.js': 'three', threejs: 'three', echart: 'echarts', greensock: 'gsap', 'gsap.min.js': 'gsap', 'd3.min.js': 'd3',
  'd3.js': 'd3', 'echarts.min.js': 'echarts', mathjax3: 'mathjax', 'world-atlas.json': 'world-atlas',
  'opentype.js': 'opentype', opentypejs: 'opentype', simplexnoise: 'simplex-noise', 'simplex-noise.js': 'simplex-noise'
}

function editDistance(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i += 1) {
    let prev = dp[0]
    dp[0] = i
    for (let j = 1; j <= b.length; j += 1) {
      const tmp = dp[j]
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = tmp
    }
  }
  return dp[b.length]
}

/** 名字最像的那个（别名 → 包含关系 → 编辑距离 ≤ 2） */
function nearestName(name: string, names: readonly string[]): string | null {
  const q = name.toLowerCase().replace(/@[^/]*$/, '').replace(/(\.min)?\.(js|mjs|css|json)$/, '')
  if (names.includes(q)) return q
  if (LIB_ALIAS[q] && names.includes(LIB_ALIAS[q])) return LIB_ALIAS[q]
  const within = names.filter((n) => n.length >= 3 && (q.includes(n) || n.includes(q)))
  if (within.length) return within.sort((a, b) => Math.abs(a.length - q.length) - Math.abs(b.length - q.length))[0]
  let best: string | null = null
  let score = 3
  for (const n of names) {
    const d = editDistance(q, n)
    if (d < score) {
      score = d
      best = n
    }
  }
  return best
}

type Script = { attrs: string; body: string; module: boolean; src: string | null; n: number }

function scriptsOf(html: string): Script[] {
  const out: Script[] = []
  let n = 0
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const attrs = m[1]
    const type = (/\btype\s*=\s*["']?([^"'\s>]+)/i.exec(attrs)?.[1] ?? '').toLowerCase()
    // importmap / JSON 数据 / 着色器源码不是 JS
    if (type && !/^(module|text\/javascript|application\/javascript|javascript|text\/babel)$/.test(type)) continue
    const src = /\bsrc\s*=\s*["']([^"']*)["']/i.exec(attrs)?.[1] ?? /\bsrc\s*=\s*([^\s"'>]+)/i.exec(attrs)?.[1] ?? null
    n += 1
    out.push({ attrs, body: m[2], module: type === 'module', src, n })
  }
  return out
}

type Decl = { kind: 'let' | 'const' | 'var'; name: string }

/**
 * 去掉 JS 注释（字符串、模板字符串、正则原样保留），顺便记下顶层（不在任何括号里）的 let / const / var 声明。
 * 不是完整的解析器：正则字面量按「前一个符号」猜，猜错了最多漏报，不会凭空多出声明。
 */
function scanJs(src: string): { code: string; decls: Decl[] } {
  const decls: Decl[] = []
  let out = ''
  let depth = 0
  const tpl: number[] = []
  let prev = ''
  let word = ''
  let i = 0
  const n = src.length
  const isId = (ch: string): boolean => /[\w$]/.test(ch)
  while (i < n) {
    const c = src[i]
    const d = i + 1 < n ? src[i + 1] : ''
    if (c === '/' && d === '/') {
      while (i < n && src[i] !== '\n') i += 1
      continue
    }
    if (c === '/' && d === '*') {
      const e = src.indexOf('*/', i + 2)
      i = e < 0 ? n : e + 2
      out += ' '
      continue
    }
    if (c === '"' || c === "'") {
      let j = i + 1
      while (j < n && src[j] !== c && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1
      out += src.slice(i, j + 1)
      i = j + 1
      prev = c
      word = ''
      continue
    }
    if (c === '`' || (c === '}' && tpl.length > 0 && depth - 1 === tpl[tpl.length - 1])) {
      if (c === '}') {
        tpl.pop()
        depth -= 1
      }
      let j = i + 1
      while (j < n && src[j] !== '`' && !(src[j] === '$' && src[j + 1] === '{')) j += src[j] === '\\' ? 2 : 1
      if (j < n && src[j] === '$') {
        tpl.push(depth)
        depth += 1
        out += src.slice(i, j + 2)
        i = j + 2
        prev = '{'
        word = ''
        continue
      }
      out += src.slice(i, j + 1)
      i = j + 1
      prev = '`'
      word = ''
      continue
    }
    if (c === '/') {
      const regexOk = !prev || /[(,=:[!&|?{};+\-*%<>~^]/.test(prev) || /^(return|typeof|instanceof|in|of|new|delete|void|throw|case|do|else|yield|await)$/.test(word)
      if (regexOk) {
        let j = i + 1
        let cls = false
        while (j < n && src[j] !== '\n') {
          const ch = src[j]
          if (ch === '\\') {
            j += 2
            continue
          }
          if (ch === '[') cls = true
          else if (ch === ']') cls = false
          else if (ch === '/' && !cls) break
          j += 1
        }
        j += 1
        while (j < n && /[a-z]/i.test(src[j])) j += 1
        out += src.slice(i, j)
        i = j
        prev = '/'
        word = ''
        continue
      }
    }
    if (isId(c) && !(i > 0 && isId(src[i - 1]))) {
      let j = i
      while (j < n && isId(src[j])) j += 1
      const w = src.slice(i, j)
      if (depth === 0 && (w === 'let' || w === 'const' || w === 'var') && src[i - 1] !== '.') {
        const m = /^\s+([A-Za-z_$][\w$]*)/.exec(src.slice(j, j + 80))
        if (m) decls.push({ kind: w, name: m[1] })
      }
      out += w
      i = j
      prev = w[w.length - 1]
      word = w
      continue
    }
    if (c === '(' || c === '[' || c === '{') depth += 1
    else if (c === ')' || c === ']' || c === '}') depth = Math.max(0, depth - 1)
    if (!/\s/.test(c)) {
      prev = c
      word = ''
    }
    out += c
    i += 1
  }
  return { code: out, decls }
}

/** 函数调用的参数文本：从 open（'(' 的位置）到配对的 ')'（字符串里的括号不算），最多看 1500 个字符 */
function callArgs(code: string, open: number): string {
  let depth = 0
  let quote = ''
  const end = Math.min(code.length, open + 1500)
  for (let i = open; i < end; i += 1) {
    const c = code[i]
    if (quote) {
      if (c === '\\') i += 1
      else if (c === quote) quote = ''
      continue
    }
    if (c === '"' || c === "'" || c === '`') quote = c
    else if (c === '(' || c === '{' || c === '[') depth += 1
    else if (c === ')' || c === '}' || c === ']') {
      depth -= 1
      if (depth === 0) return code.slice(open + 1, i)
    }
  }
  return code.slice(open + 1, end)
}

/** 联网地址 → 该换成的本地写法 */
function localFor(url: string): string {
  const u = url.toLowerCase()
  const file = /\/([A-Za-z0-9_-]+?)(?:\.min)?\.js(?:[?#].*)?$/.exec(url)?.[1] ?? ''
  const script = (lib: MgLibraryName, path = LIB_ENTRY[lib]): string => `<script src="kb-mg://lib/${lib}/${path}"></script>`
  if (/fonts\.(googleapis|gstatic)|fonts\.loli|fontawesome|\.woff2?(\?|#|$)|\.ttf(\?|#|$)|\.otf(\?|#|$)/.test(u)) {
    return '字体不能从网上加载：删掉这行，font-family 写系统字体（"Microsoft YaHei", "PingFang SC", sans-serif）或 设置 → 字体 里下载好的字体'
  }
  if (/gsap|greensock/.test(u)) return script('gsap', /^[A-Z]/.test(file) ? `dist/${file}.min.js` : LIB_ENTRY.gsap)
  if (/d3-geo-projection/.test(u)) return script('d3-geo-projection')
  if (/topojson-server/.test(u)) return script('topojson-server')
  if (/world-atlas|countries-\d+m|land-\d+m/.test(u)) return 'fetch("kb-mg://lib/world-atlas/countries-110m.json")（本地的世界地图数据）'
  if (/datav|geojson|geo\.json|100000_full|china[\w-]*\.json/.test(u)) {
    return '地图数据用本地的：中国省市先 mg_data 装 china 包，再用 MGKit.geo（mg_reference topic=kits name=geo）；世界地图 fetch("kb-mg://lib/world-atlas/countries-110m.json")'
  }
  if (/topojson/.test(u)) return script('topojson')
  if (/\bd3(@|\/|\.v?\d|\.min|\.js)|\/d3$/.test(u)) return script('d3')
  if (/three/.test(u)) return 'import * as THREE from "three"（<script type="module"> 里写；扩展 import … from "three/addons/…"，import map 已经配好）'
  if (/echarts/.test(u)) return script('echarts')
  if (/anime/.test(u)) return script('anime')
  if (/lottie|bodymovin/.test(u)) return script('lottie')
  if (/matter/.test(u)) return script('matter')
  if (/rough-notation/.test(u)) return script('rough-notation')
  if (/rough/.test(u)) return script('rough')
  if (/katex/.test(u)) return `${script('katex')}（样式 <link rel="stylesheet" href="kb-mg://lib/katex/dist/katex.min.css">）`
  if (/mathjax/.test(u)) return script('mathjax')
  if (/hanzi-writer-data/.test(u)) return 'fetch("kb-mg://lib/hanzi-data/<字>.json")'
  if (/hanzi-writer/.test(u)) return script('hanzi')
  if (/chart\.xkcd|chart-xkcd/.test(u)) return script('xkcd')
  if (/tabler/.test(u)) return '图标用本地的 kb-mg://lib/icons/icons/outline/<名>.svg（mg_reference topic=icons 搜名字）'
  if (/dagre/.test(u)) return script('dagre')
  if (/highlight/.test(u)) return script('hljs')
  if (/polygon-clipping/.test(u)) return script('polygon-clipping')
  if (/\.(png|jpe?g|webp|gif|avif|svg)(\?|#|$)|unsplash|picsum|pexels|imgur|placehold/.test(u)) {
    return "网上的图片拉不到：用户素材用 write_mg_scene 的 assets 传进来、代码里 MG.asset('名字')；图标用 kb-mg://lib/icons/icons/outline/<名>.svg"
  }
  if (/\.(mp4|webm|mov|mp3|wav|m4a|ogg)(\?|#|$)/.test(u)) return '网上的音视频拉不到：视频素材用 assets 传进来（MG.asset）；声音用 MG.sfx / MG.music'
  return '改用本地库 kb-mg://lib/<名>/…（有哪些库：mg_reference topic=libs）'
}

/** 场景 HTML 的静态检查：保存前跑（不拦保存），结果放进 write_mg_scene 返回的「静态检查」 */
export function lintMgHtml(html: string, opts: MgLintOptions): MgLintIssue[] {
  const issues: MgLintIssue[] = []
  const push = (code: string, level: 'error' | 'warn', message: string, fix: string): void => {
    if (issues.length < 16 && !issues.some((x) => x.code === code && x.message === message)) issues.push({ code, level, message, fix })
  }
  const src = String(html || '').replace(/<!--[\s\S]*?-->/g, '')
  const scripts = scriptsOf(src)
  const scans = scripts.map((s) => ({ s, scan: scanJs(s.body) }))
  const js = scans.map((x) => x.scan.code).join('\n;\n')
  const styleText = [...src.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)].map((m) => m[1].replace(/\/\*[\s\S]*?\*\//g, ' ')).join('\n')
  const inlineStyles = [...src.matchAll(/\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)].map((m) => m[1] ?? m[2] ?? '').join(';\n')
  const markup = src.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '').replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, '')
  const css = `${styleText}\n${inlineStyles}`

  // ① 联网地址：场景里不许联网，这些请求全被拦下（库没加载 → 后面全是 xxx is not defined）
  const external = new Map<string, string>()
  const note = (url: string, where: string): void => {
    const u = url.trim()
    if (u && !external.has(u)) external.set(u, where)
  }
  for (const s of scripts) if (s.src && /^(?:https?:)?\/\//i.test(s.src.trim())) note(s.src, 'script')
  for (const m of markup.matchAll(/<link\b[^>]*?\bhref\s*=\s*["']?((?:https?:)?\/\/[^"'\s>]+)/gi)) note(m[1], 'link')
  for (const m of markup.matchAll(/<(img|video|audio|source|iframe|image|use|embed|object|track)\b[^>]*?\s(?:src|href|xlink:href|poster|data)\s*=\s*["']?((?:https?:)?\/\/[^"'\s>]+)/gi)) note(m[2], m[1])
  for (const m of css.matchAll(/@import\s+(?:url\(\s*)?["']?((?:https?:)?\/\/[^"')\s;]+)/gi)) note(m[1], '@import')
  for (const m of css.matchAll(/url\(\s*["']?((?:https?:)?\/\/[^"')\s]+)/gi)) note(m[1], 'url()')
  for (const m of js.matchAll(/\b(?:fetch|import|d3\s*\.\s*(?:json|csv|tsv|text|xml|dsv|image|html|svg|buffer|blob))\s*\(\s*["'`]((?:https?:)?\/\/[^"'`\s]+)/g)) note(m[1], 'fetch')
  for (const m of js.matchAll(/\b(?:from|import)\s*["']((?:https?:)?\/\/[^"'\s]+)/g)) note(m[1], 'import')
  for (const m of js.matchAll(/\.\s*(?:load|loadAsync|setPath|open)\s*\(\s*(?:["'](?:GET|POST)["']\s*,\s*)?["'`]((?:https?:)?\/\/[^"'`\s]+)/g)) note(m[1], 'load')
  for (const m of js.matchAll(/(?:\.|\b)(?:src|href|path)\s*[:=]\s*["'`]((?:https?:)?\/\/[^"'`\s]+)/g)) note(m[1], 'js')
  for (const m of js.matchAll(/url\(\s*["']?((?:https?:)?\/\/[^"')\s`]+)/g)) note(m[1], 'url()')
  for (const m of js.matchAll(/new\s+WebSocket\s*\(\s*["'`](wss?:\/\/[^"'`\s]+)/g)) note(m[1], 'websocket')
  if (external.size) {
    const urls = [...external.keys()]
    const hints = [...new Set(urls.map(localFor))]
    push(
      'external-url',
      'error',
      `场景里不许联网，这些地址全会被拦下、加载不了：${urls.slice(0, 4).map((u) => u.slice(0, 90)).join('、')}${urls.length > 4 ? ` 等 ${urls.length} 个` : ''}`,
      hints.slice(0, 4).join('；')
    )
  }

  // ② 本地库 / 工具包名字不对（404，库没加载）
  const libs = [...opts.libs]
  const kits = [...opts.kits]
  const known = new Set([...libs, 'mg'])
  const badLibs = new Set<string>()
  for (const m of src.matchAll(/kb-mg:\/\/lib\/([^/"'`\s)?#]+)/g)) if (!known.has(m[1])) badLibs.add(m[1])
  for (const name of badLibs) {
    const near = nearestName(name, libs)
    push(
      'unknown-lib',
      'error',
      `kb-mg://lib/${name}/ 不存在：本地库里没有「${name}」（库名不是 npm 包名）`,
      near ? `改成 kb-mg://lib/${near}/${LIB_ENTRY[near as MgLibraryName] ?? '…'}（全部库：mg_reference topic=libs）` : `有这些库：${libs.join('、')}（mg_reference topic=libs）`
    )
  }
  // kb-mg://lib/mg/ 下面还有运行时自带的贴图等资源：只查工具包（kit/<名>.js）和「少写了 kit/」这两种
  for (const m of src.matchAll(/kb-mg:\/\/lib\/mg\/([^"'`\s)?#]+)/g)) {
    const rest = m[1]
    const kitPath = /^kit\/([^/]+)$/.exec(rest)
    const name = (kitPath ? kitPath[1] : rest).replace(/\.js$/, '')
    if (!kitPath) {
      if (/^[\w-]+\.js$/.test(rest) && kits.includes(name)) push('unknown-kit', 'error', `工具包地址少了 kit/：kb-mg://lib/mg/${rest}`, `改成 kb-mg://lib/mg/kit/${name}.js`)
      continue
    }
    if (kits.includes(name)) {
      if (!/\.js$/.test(kitPath[1])) push('unknown-kit', 'error', `工具包地址少了 .js：kb-mg://lib/mg/kit/${kitPath[1]}`, `改成 kb-mg://lib/mg/kit/${name}.js`)
      continue
    }
    if (!/\.js$/.test(kitPath[1])) continue
    const near = nearestName(name, kits)
    push(
      'unknown-kit',
      'error',
      `没有工具包「${name}」：kb-mg://lib/mg/kit/${kitPath[1]} 会 404`,
      `${near ? `是不是 kb-mg://lib/mg/kit/${near}.js？` : ''}有这些工具包：${kits.join('、')}（mg_reference topic=kits）`
    )
  }
  // 普通 <script src> 引了库里的 ES 模块源码（包根目录）而不是打包版：浏览器报 SyntaxError / 全局变量没有
  for (const s of scripts) {
    const url = s.src ? s.src.trim() : ''
    const m = /^kb-mg:\/\/lib\/([^/]+)\/(.+)$/.exec(url)
    if (!m || s.module) continue
    const lib = m[1] as MgLibraryName
    if (!UMD_DIR_LIBS.includes(lib)) continue
    const entry = LIB_ENTRY[lib]
    const dir = entry.slice(0, entry.lastIndexOf('/') + 1)
    if (dir && !m[2].startsWith(dir)) {
      const file = m[2].split('/').pop() ?? ''
      const want = lib === 'gsap' && /^[A-Z]\w+(\.min)?\.js$/.test(file) ? `dist/${file.replace(/(\.min)?\.js$/, '')}.min.js` : entry
      push('lib-path', 'warn', `<script src="${url}"> 的路径不对：普通 <script> 要用 ${dir} 里的打包版（别的位置是 ES 模块源码或者根本没有这个文件）`, `改成 kb-mg://lib/${lib}/${want}`)
    }
  }

  // ③ GSAP 时间线没登记：暂停的时间线没人推，整段不动（页面还引了场景目录里自己的 .js：登记可能写在那边，看不到就不报）
  const localScripts = scripts.some((s) => s.src && !/^(kb-mg:|https?:|\/\/|data:|blob:)/i.test(s.src.trim()))
  if (!localScripts && /\bgsap\s*\.\s*timeline\s*\(/.test(js) && !/\bMG\s*\.\s*add\s*\(/.test(js) && !/__timelines/.test(js)) {
    const paused = [...js.matchAll(/\bgsap\s*\.\s*timeline\s*\(/g)].some((m) => /\bpaused\s*:\s*(true|!0|1)\b/.test(callArgs(js, (m.index ?? 0) + m[0].length - 1)))
    if (paused) push('timeline-unregistered', 'error', 'gsap.timeline({ paused: true }) 建好了，但没有 MG.add(tl) 登记：暂停的时间线没人推，整段动画不会动', '建完时间线后加一句 MG.add(tl)（或 window.__timelines.main = tl）')
    else push('timeline-unregistered', 'warn', 'gsap.timeline() 没有 MG.add(tl) 登记：只能跟着全局时钟大致在跑，运行时没法逐帧精确对齐（预览跳帧、分段渲染可能对不上）', '写成 const tl = gsap.timeline({ paused: true }); …; MG.add(tl)')
  }

  // ④ CSS 用 transform: translate(-50%…) 居中的元素又被 GSAP 动 x / y：GSAP 接管整个 transform，居中偏移被改掉，元素跳位
  const centered = new Set<string>()
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!/transform\s*:[^;}]*translate(?:X|Y|3d)?\([^)]*-50%/i.test(m[2])) continue
    for (const sel of m[1].split(',')) {
      const last = /([#.][\w-]+)(?::[\w-]+(?:\([^)]*\))?)*\s*$/.exec(sel.trim())
      if (last) centered.add(last[1])
    }
  }
  if (centered.size) {
    const vars = new Map<string, string>()
    for (const m of js.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*document\s*\.\s*(querySelector|getElementById)\s*\(\s*["'`]([^"'`]+)["'`]\s*\)/g)) {
      vars.set(m[1], m[2] === 'getElementById' ? `#${m[3]}` : m[3])
    }
    // 标签上同时写了 id 和 class：CSS 按 .title 居中、GSAP 按 #main 动的也是同一个元素
    const classesOf = new Map<string, string[]>()
    for (const m of markup.matchAll(/<[a-zA-Z][\w-]*\b([^>]*)>/g)) {
      const id = /\bid\s*=\s*["']([^"']+)["']/.exec(m[1])?.[1]
      const cls = /\bclass\s*=\s*["']([^"']+)["']/.exec(m[1])?.[1]
      if (id && cls) classesOf.set(`#${id}`, cls.split(/\s+/).filter(Boolean).map((c) => `.${c}`))
    }
    const hasToken = (target: string, sel: string): boolean => new RegExp(`(^|[\\s>+~,])${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`).test(target)
    const hitSel = (target: string): { rule: string; el: string } | null => {
      for (const rule of centered) {
        if (hasToken(target, rule)) return { rule, el: rule }
        for (const [idSel, classes] of classesOf) if (classes.includes(rule) && hasToken(target, idSel)) return { rule, el: idSel }
      }
      return null
    }
    const moved = new Map<string, string>()
    for (const m of js.matchAll(/\.\s*(to|from|fromTo|set)\s*\(\s*(?:(["'`])([^"'`]+)\2|([A-Za-z_$][\w$]*))\s*,/g)) {
      const target = m[3] ?? (m[4] ? vars.get(m[4]) : undefined)
      if (!target) continue
      const hit = hitSel(target)
      if (!hit || moved.has(hit.el)) continue
      const args = callArgs(js, (m.index ?? 0) + m[0].indexOf('('))
      if (/(?<![\w$.])[xy]\s*:/.test(args)) moved.set(hit.el, hit.rule)
    }
    for (const [el, rule] of [...moved].slice(0, 3)) {
      push(
        'transform-conflict',
        'warn',
        `${el}${rule !== el ? `（CSS 规则 ${rule}）` : ''} 用 transform: translate(-50%…) 居中，GSAP 又在动它的 x / y：GSAP 会接管整个 transform，CSS 的居中偏移被改掉，元素会跳位`,
        `去掉 CSS 里的 transform，改成 gsap.set('${el}', { xPercent: -50, yPercent: -50 })（之后 x / y 照常动），或者用 flex / inset:0 + margin:auto 居中`
      )
    }
  }

  // ⑤ 普通脚本的顶层声明：撞了浏览器保留的全局名 / 同一个名字声明两次 → 整段脚本不执行
  const RESERVED = new Set(['top', 'location', 'document', 'window'])
  const seen = new Map<string, { kind: Decl['kind']; n: number }>()
  for (const { s, scan } of scans) {
    if (s.module || s.src) continue
    for (const d of scan.decls) {
      if (RESERVED.has(d.name)) {
        push(
          'reserved-global',
          'error',
          d.kind === 'var'
            ? `第 ${s.n} 段 <script> 顶层写了 var ${d.name}：${d.name} 是浏览器保留的全局变量，赋不上值（永远是浏览器自己的对象），后面用到它就错`
            : `第 ${s.n} 段 <script> 顶层写了 ${d.kind} ${d.name}：${d.name} 是浏览器保留的全局名，SyntaxError（Identifier '${d.name}' has already been declared），整段脚本都不会执行`,
          `换个名字（比如 ${d.name === 'top' ? 'topY / marginTop' : `my${d.name[0].toUpperCase()}${d.name.slice(1)}`}），或者把代码包进 (() => { … })() 里`
        )
        continue
      }
      const before = seen.get(d.name)
      if (before && (before.kind !== 'var' || d.kind !== 'var')) {
        push(
          'duplicate-declaration',
          'error',
          `顶层的 ${d.name} 声明了两次（${before.n === s.n ? `第 ${s.n} 段 <script> 里` : `第 ${before.n} 段和第 ${s.n} 段 <script>`}，${before.kind} / ${d.kind}）：SyntaxError（Identifier '${d.name}' has already been declared），${before.n === s.n ? '这段' : '后一段'}脚本整段不执行`,
          '删掉重复的那句（或改名），或者把每段脚本包进 (() => { … })() 里'
        )
      }
      if (!before) seen.set(d.name, { kind: d.kind, n: s.n })
    }
  }

  // ⑥ d3 地图投影没按画布 fit：默认投影按 960×500 算，地图很小、偏在一边（中国会缩在右上角）
  const proj = /\bd3\s*\.\s*geo(Mercator|NaturalEarth1|Equirectangular|Orthographic|ConicConformal|ConicEqualArea|ConicEquidistant|AlbersUsa|Albers|EqualEarth|TransverseMercator|AzimuthalEqualArea|AzimuthalEquidistant|Stereographic|Gnomonic|Robinson|WinkelTriple|Miller|Mollweide)\s*\(/.exec(js)
  if (proj && !/\.\s*(fitSize|fitExtent|fitWidth|fitHeight|scale)\s*\(/.test(js)) {
    push(
      'projection-not-fitted',
      'warn',
      `用了 d3.geo${proj[1]}() 但没有 fitSize / fitExtent / scale：默认投影按 960×500 的画布算，地图会很小、偏在一边（或整个画在画面外）`,
      'projection.fitSize([MG.config.width, MG.config.height], geojson)，或 fitExtent([[左, 上], [右, 下]], geojson) 留出标题位置'
    )
  }
  return issues
}

/** 静态检查的一条 → 给模型看的一行 */
export function formatLintIssue(issue: MgLintIssue): string {
  return `${issue.level === 'error' ? '错误' : '提醒'}：${issue.message}——${issue.fix}`
}

// ---------------------------------------------------------------------------
// 抽帧结果 → 画面检查
// ---------------------------------------------------------------------------

export type MgFrameReviewInput = {
  /** 每张图怎么称呼（preview：图1、图2…；write 的探测帧：1.00s…），和 times 同顺序 */
  labels: string[]
  times: number[]
  /** 帧号（同一帧抓了两次时不比「有没有变化」） */
  frames?: number[]
  stats?: Array<MgFrameStat | null>
  audits?: Array<MgFrameAudit | null>
  console?: string[]
  errors?: MgRuntimeError[]
  info?: MgSceneInfo
  meta: { duration: number; width: number; height: number; transparent?: boolean }
}

export type MgFrameReview = {
  /** 「画面检查」：一行一条，严重的在前 */
  checks: string[]
  /** 严重问题的短语（拼进 message：「已保存，但画面有问题（…）」）；空 = 没有严重问题 */
  severe: string[]
  /** 每张图一句话（preview 的 message 用），和 labels 同顺序；'' = 没发现什么 */
  perImage: string[]
  /** 给看图模型的提示：程序已经查出来的问题（没有就是 ''） */
  visionHint: string
  /** 画面检查里带了 MGStudio 的分镜问题（「提醒」里同样的 [分镜] 行可以去掉） */
  studio: boolean
}

const GEOMETRY = new Set(['text-offscreen', 'text-overlap', 'text-clipped', 'svg-empty', 'svg-offview', 'svg-tiny'])
const SEVERE_KIND: Record<string, string> = {
  'svg-nan': 'SVG 路径 / 属性是 NaN',
  'svg-empty': 'SVG 没画出东西',
  'svg-offview': 'SVG 内容画在可视范围外',
  'img-broken': '图片没加载出来'
}
const CONSOLE_NOISE = [
  /Electron Security Warning/i,
  /\[Violation\]/,
  /DevTools/,
  /GPU stall due to ReadPixels/i,
  /Autofocus processing/i,
  /AudioContext was not allowed/i,
  /was preloaded using link preload/i,
  /willReadFrequently/i,
  /GL Driver Message/i
]

/** 数字抹成 #：同一个元素在不同帧里文字带着计数 / 时间码，去重时当成同一个 */
const normEl = (s: string): string => s.replace(/\d+(?:[.,:]\d+)*/g, '#')
const hexNear = (hex: string, target: string): boolean => {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return false
  for (let k = 1; k < 7; k += 2) if (Math.abs(parseInt(hex.slice(k, k + 2), 16) - parseInt(target.slice(k, k + 2), 16)) > 10) return false
  return true
}

/**
 * 把一次抽帧的全部机器检查整理成给模型看的「画面检查」。
 * 空白 / 几乎空白按主色覆盖率 + 边缘占比判断；DOM 自检的问题跨帧去重，只在入场途中出现一下（后面的帧里那个元素停稳了、没问题）的去掉。
 */
export function reviewMgFrames(input: MgFrameReviewInput): MgFrameReview {
  const { labels, times, meta, info } = input
  const D = meta.duration
  const lines: Array<{ prio: number; text: string }> = []
  const severe: string[] = []
  const perImage = labels.map(() => [] as string[])
  const add = (prio: number, text: string): void => {
    if (!lines.some((l) => l.text === text)) lines.push({ prio, text })
  }
  const addSevere = (s: string): void => {
    if (!severe.includes(s)) severe.push(s)
  }
  const order = labels.map((_, i) => i).sort((a, b) => (times[a] ?? 0) - (times[b] ?? 0))
  const stats = input.stats ?? []
  const pct = (v: number): string => `${Math.round(v * 100)}%`
  const opening = (t: number): boolean => t <= Math.min(1.2, 0.25 * D)
  const ending = (t: number): boolean => t >= D - Math.max(0.35, 0.06 * D)

  // ── 像素：空白 / 几乎空白 / 两张一样 ─────────────────────────
  const empty = new Set<number>()
  const seriousEmpty: string[] = []
  const softEmpty: Array<{ i: number; text: string }> = []
  // 透明叠加层中途是空的（闪白 / 光效只在某一刻出现、角标来了又走）：不算严重，空得多了才提一句
  const overlayGaps: string[] = []
  for (const i of order) {
    const st = stats[i]
    if (!st) continue
    const edges = typeof st.edges === 'number' ? st.edges : 1
    const gray = meta.transparent && hexNear(st.dominant, '#6e6e6e')
    // 透明叠加层的柔光 / 漏光 / 闪白 / 暗角：没有边缘，但把预览垫的灰染了色、提了亮 —— 画了东西，不是空白
    const glow = !!meta.transparent && edges < 0.012 && (!gray || st.coverage < 0.9 || Math.abs(st.meanL - 110) > 10 || st.stdL > 8)
    const isEmpty = !glow && ((st.coverage >= 0.985 && edges < 0.012) || edges < 0.002)
    const what = gray ? '全是预览垫的灰 = 透明场景什么都没画' : `${pct(st.coverage)} 是 ${st.dominant}`
    const t = times[i] ?? 0
    if (glow) {
      perImage[i].push('柔光 / 渐变（没有图形文字；透明叠加层的光效正常）')
    } else if (isEmpty) {
      empty.add(i)
      perImage[i].push(`空白（${what}）`)
      if (opening(t)) softEmpty.push({ i, text: `${labels[i]} 开场还是空白（${what}）：主体来得太晚？第一秒最好就有东西（故意留白可以忽略）` })
      else if (ending(t)) softEmpty.push({ i, text: `${labels[i]} 结尾已经清空（${what}）：不是故意的出场 / 转场的话，检查出场动画是不是太早` })
      else if (meta.transparent) overlayGaps.push(labels[i])
      else seriousEmpty.push(labels[i])
    } else if (st.coverage >= 0.95 && !gray) {
      // 透明叠加层（字幕条、角标）本来就只占一小块，不算「几乎空白」
      perImage[i].push(`几乎空白（${pct(st.coverage)} 是 ${st.dominant}）`)
      if (st.coverage >= 0.97 && !opening(t) && !ending(t)) add(30, `${labels[i]} 几乎空白：${pct(st.coverage)} 都是背景色 ${st.dominant}——主体太小、太淡或还没入场？视频画面要撑满（主体占画面宽 60% 以上）`)
    }
  }
  const withStats = order.filter((i) => stats[i])
  const allEmpty = withStats.length > 0 && withStats.every((i) => empty.has(i))
  // 中段空白是真问题：开场 / 结尾的空白并进同一句说，不再单独提醒；没有中段空白时，开场 / 结尾的空白只轻轻提一句
  if (seriousEmpty.length || allEmpty) {
    const emptyLabels = order.filter((i) => empty.has(i)).map((i) => labels[i])
    const which = allEmpty && emptyLabels.length > 2 ? `全部 ${emptyLabels.length} 张图` : emptyLabels.join('、')
    const i0 = order.find((i) => empty.has(i) && seriousEmpty.includes(labels[i])) ?? order.find((i) => empty.has(i)) ?? order[0]
    const st = stats[i0]
    const gray = st && meta.transparent && hexNear(st.dominant, '#6e6e6e')
    add(0, `${which} 画面空白${st ? `：${gray ? '全是预览垫的灰（透明场景 = 什么都没画）' : `${pct(st.coverage)} 都是 ${st.dominant}，没有任何图形或文字`}` : ''}`)
    addSevere(`${which} 画面空白`)
    const causes = [
      '① 画之前脚本就报错了（先看「脚本报错」「控制台」）',
      '② 数据没读到：中国 / 省市地图先 mg_data 装数据包，fetch 的相对路径文件要放进 files',
      ...(info?.libs?.d3 ? ['③ 投影没对准画布：d3 投影要 projection.fitSize([宽, 高], geojson)，否则画在画面外或只有一小点'] : []),
      '④ 元素尺寸是 0：svg / canvas 没写 width、height，或者容器高度是 0',
      '⑤ 颜色和背景一样（fill / stroke / color 撞色）',
      '⑥ 一直是透明的：入场动画的时间线没 MG.add(tl) 登记，from({ opacity: 0 }) 之后就停住了',
      ...(info?.libs?.three ? ['⑦ three.js：要在 MG.onRender 里 renderer.render(scene, camera)，相机要对着物体'] : []),
      ...(info?.libs?.echarts ? ['⑦ ECharts：容器要有宽高，地图要先 echarts.registerMap'] : [])
    ]
    add(1, `空白的常见原因：${causes.join('；')}`)
  } else if (!meta.transparent) for (const s of softEmpty) add(40, s.text)
  else if (overlayGaps.length >= 2) add(35, `${overlayGaps.join('、')} 叠加层是空的：中途什么都没显示——故意的（闪一下 / 来了又走）可以忽略；不是的话检查入场是不是太晚、出场是不是太早`)
  // 透明叠加层（字幕条、角标）入场前 / 出场后本来就是空的：只在每张图的一句话里标出来
  const driven = info ? info.seekables + info.onFrame + (info.onRender ?? 0) + info.animations + (info.registeredEnd > 0 ? 1 : 0) : 1
  let samePairs = 0
  let deadFrom = ''
  let deadTo = ''
  let deadDiff = 0
  for (let k = 1; k < order.length; k += 1) {
    const a = order[k - 1]
    const b = order[k]
    const st = stats[b]
    // 平均差 < 0.06（0–255）≈ 一模一样：JPEG 噪声都没变；有一点微动（呼吸、漂浮、小光点）的停留在 0.1 以上
    if (!st || !stats[a] || st.diffPrev === null || st.diffPrev >= 0.06) continue
    if (empty.has(a) || empty.has(b)) continue
    if (input.frames && input.frames[a] === input.frames[b]) continue
    const gap = Math.abs((times[b] ?? 0) - (times[a] ?? 0))
    if (gap < 0.2) continue
    perImage[b].push(`和${labels[a]}几乎一样`)
    const dead = driven === 0 && (info?.gsapEnd ?? 0) > 0
    // 动画都登记了、只是停在那儿：短暂停留、结尾定格、透明叠加层的停留都正常，只提醒长时间的死图
    if (!dead && driven > 0 && (gap < 1.5 || ending(times[b] ?? 0) || meta.transparent)) continue
    if (dead) {
      // 时间线根本没跑：连着几张都一样，合成一句「从哪张到哪张都没变」
      if (!deadFrom) deadFrom = labels[a]
      deadTo = labels[b]
      deadDiff = Math.max(deadDiff, st.diffPrev)
      continue
    }
    samePairs += 1
    if (samePairs > 2) continue
    const how =
      driven === 0
        ? '场景里没有登记任何动画（MG.add / CSS 动画 / MG.onFrame），整段是静止画面'
        : `这 ${Math.round(gap * 10) / 10} 秒完全是静止的：动画已经到位就在停留期加点微动（呼吸 / 漂浮 / 光效），否则像死图；本该还在动的话，检查后半段的动画有没有加进登记过的时间线`
    add(45, `${labels[a]}→${labels[b]} 画面${st.diffPrev === 0 ? '完全' : '几乎'}没变（平均差 ${st.diffPrev}）：${how}`)
  }
  if (deadFrom) {
    add(2, `${deadFrom}→${deadTo} 画面${deadDiff === 0 ? '完全' : '几乎'}没变（平均差 ${deadDiff}）：GSAP 动画写了却没在动——时间线没用 MG.add(tl) 登记（paused 的时间线没人推）`)
    addSevere('画面不动（动画没跑起来）')
  }

  // ── DOM 自检：跨帧去重，去掉入场途中一闪而过的 ─────────────────
  const audits = input.audits ?? []
  const okAt = order.map((i) => new Set((audits[i]?.ok ?? []).map(normEl)))
  const fineLater = (pos: number, el: string): boolean => okAt.slice(pos + 1).some((set) => set.has(normEl(el)))
  /** 整块在画外、可别的帧里它好好地在画面里：镜头推走了 / 出场了 / 还没飞进来，不算问题 */
  const fineElsewhere = (pos: number, el: string): boolean => okAt.some((set, k) => k !== pos && set.has(normEl(el)))
  const found = new Map<string, { f: MgAuditFinding; at: string[] }>()
  const small = new Map<string, { el: string; px: number }>()
  const smallAt = new Set<string>()
  let minPx = 0
  order.forEach((i, pos) => {
    const a = audits[i]
    if (!a) return
    for (const f of a.findings ?? []) {
      if (f.kind === 'text-small' && f.items?.length) {
        if (f.minPx) minPx = f.minPx
        for (const it of f.items) {
          if (fineLater(pos, it.el)) continue
          const k = normEl(it.el)
          const cur = small.get(k)
          if (!cur) small.set(k, { el: it.el, px: it.px ?? 0 })
          else if (typeof it.px === 'number') cur.px = Math.min(cur.px, it.px)
          smallAt.add(labels[i])
        }
        continue
      }
      if (GEOMETRY.has(f.kind)) {
        const els = f.els?.length ? f.els : f.el ? [f.el] : []
        if (els.some((e) => fineLater(pos, e))) continue
        if (f.full && els.some((e) => fineElsewhere(pos, e))) continue
      }
      const key = `${f.kind}|${normEl(f.el || f.msg)}`
      const cur = found.get(key)
      if (cur) {
        if (!cur.at.includes(labels[i])) cur.at.push(labels[i])
      } else found.set(key, { f, at: [labels[i]] })
      perImage[i].push(f.kind === 'text-offscreen' ? '文字出框' : f.kind === 'text-overlap' ? '文字重叠' : f.kind === 'text-clipped' ? '文字被裁' : SEVERE_KIND[f.kind] ?? '')
    }
  })
  const audited = order.filter((i) => audits[i]).length
  for (const { f, at } of found.values()) {
    // 整块在画外：只有每一张都在画外才算（镜头推走 / 还没飞进来 / 出场的，别的帧里总有一张不是这样）
    if (f.full && at.length < audited) continue
    const where = `[${at.join('、')}]`
    const isSevere = Boolean(SEVERE_KIND[f.kind]) || (f.kind === 'text-offscreen' && f.level === 'error')
    add(isSevere ? 5 : f.level === 'error' ? 10 : 35, `${where} ${f.msg}`)
    if (isSevere) addSevere(SEVERE_KIND[f.kind] ?? '文字出了画面')
  }
  if (small.size) {
    const list = [...small.values()].sort((a, b) => a.px - b.px)
    const need = minPx || Math.round((18 * Math.min(meta.width, meta.height)) / 1080)
    const body = Math.round((40 * Math.min(meta.width, meta.height)) / 1080)
    add(
      38,
      `[${[...smallAt].join('、')}] ${list.length} 处文字太小（最小 ${Math.round(list[0].px)}px；这个画面的字至少要 ${need}px，正文最好 ${body}px 以上）：${list
        .slice(0, 4)
        .map((s) => `${s.el} ${Math.round(s.px)}px`)
        .join('、')}${list.length > 4 ? ' 等' : ''}——视频在手机上看，把字号放大`
    )
  }

  // ── 控制台：报错 / 警告（和「脚本报错」重复的、浏览器噪音不要） ───────
  const errorTexts = (input.errors ?? []).map((e) => String(e.message || '').slice(0, 60)).filter((s) => s.length >= 12)
  // 「<path> attribute d: Expected number, "MNaN…"」这种浏览器报错，上面的 SVG NaN 检查已经带着元素和改法说过了
  const nanReported = [...found.values()].some((x) => x.f.kind === 'svg-nan')
  const consoleSeen = new Set<string>()
  let consoleErrors = 0
  let consoleShown = 0
  for (const raw of input.console ?? []) {
    const m = /^\[(\w+)\]\s*([\s\S]*)$/.exec(String(raw))
    const level = m ? (/^(error|3)$/i.test(m[1]) ? 'error' : 'warning') : 'warning'
    let text = (m ? m[2] : String(raw)).replace(/\s+/g, ' ').trim()
    if (!text || CONSOLE_NOISE.some((re) => re.test(text))) continue
    if (errorTexts.some((e) => text.includes(e) || e.includes(text.slice(0, 60)))) continue
    if (nanReported && /attribute [\w:-]+: Expected (number|length)/i.test(text)) continue
    text = text
      .replace(/because it violates the following Content Security Policy directive.*$/i, '（场景里不许联网，被安全策略拦下）')
      .replace(/net::ERR_BLOCKED_BY_CLIENT/g, 'net::ERR_BLOCKED_BY_CLIENT（场景里不许联网）')
    const key = normEl(text).slice(0, 120)
    if (consoleSeen.has(key)) continue
    consoleSeen.add(key)
    if (level === 'error') consoleErrors += 1
    if (consoleShown >= 8) continue
    consoleShown += 1
    add(level === 'error' ? 12 : 50, `控制台 [${level}] ${text.slice(0, 200)}`)
  }
  if (consoleErrors) addSevere(`控制台有 ${consoleErrors} 条错误`)

  // ── MGStudio 分镜报告 ─────────────────────────────────────
  let studio = false
  const report = info?.studio
  if (report) {
    if (report.error) {
      studio = true
      add(3, `[分镜] ${String(report.error).slice(0, 240)}——先看「脚本报错」；分镜 JSON 的写法见 mg_reference topic=kits name=studio`)
      addSevere('分镜没搭起来')
    }
    const issues = (report.issues ?? []).filter((x) => x && (x.level === 'error' || x.level === 'warn'))
    let errs = 0
    for (const x of issues.slice(0, 6)) {
      studio = true
      if (x.level === 'error') errs += 1
      add(x.level === 'error' ? 8 : 36, `[分镜] ${x.path ? `${x.path}：` : ''}${String(x.msg ?? '').slice(0, 200)}${x.fix ? `——${String(x.fix).slice(0, 120)}` : ''}`)
    }
    if (errs) addSevere(`分镜有 ${errs} 个错误`)
    const fonts = (report.missingFonts ?? []).filter((f) => f && f.family)
    if (fonts.length) {
      add(60, `主题字体没装：${fonts.slice(0, 4).map((f) => `${f.family}（${f.role ?? '字体'}，现在用 ${f.using ?? '系统默认'}）`).join('、')}——设置 → 字体 可以下载字体包；不装也能出片，只是字形不同`)
    }
  }

  lines.sort((a, b) => a.prio - b.prio)
  const checks = lines.slice(0, 20).map((l) => l.text)
  const visionHint = checks.length
    ? `程序已经查出这些问题（先对照图片确认，再逐项看其它方面）：${checks
      .filter((c) => !c.startsWith('空白的常见原因'))
      .slice(0, 5)
      .map((c) => c.slice(0, 140))
      .join('；')}`
    : ''
  return { checks, severe, perImage: perImage.map((p) => [...new Set(p.filter(Boolean))].join('，')), visionHint, studio }
}
