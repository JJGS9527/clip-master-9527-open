// 打包 MGCore：packages/preview-engine/src/mg 的 23 个确定性动效模块 + htmlFacade.ts 的便捷函数
// → apps/desktop/resources/mg/kit/core.js（浏览器 IIFE，全局 MGCore，同时挂到 window.MGKit.core）。
//
// 用法（仓库根目录）：npm run build:mg-core（= node scripts/build-mg-core.mjs）
// 改了 mg 模块或 htmlFacade.ts 之后手动跑一次，把生成的 core.js 一起提交。不接入应用构建（electron-vite 不管它）。
//
// 文件头第一段文档注释就是 mg_reference topic=core 给 AI 看的 API 说明（main/mgScene.ts 的 mgKitDoc 读它）。
// 背景 / 粒子 / 弹簧预设清单是先打一遍包、在 vm 里跑出来再写进文档的：文档里的名字和代码永远一致。
// 写文件前自检：文档里不能有注释结束符、整份能编译、在只有 window 的沙箱里能执行并挂上 MGKit.core。

import esbuild from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import zlib from 'node:zlib'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const ENTRY = join(ROOT, 'packages/preview-engine/src/mg/htmlFacade.ts')
const OUT = join(ROOT, 'apps/desktop/resources/mg/kit/core.js')
const FOOTER = 'window.MGKit = window.MGKit || {}; window.MGKit.core = MGCore;'
const END = '*' + '/'

const common = {
  entryPoints: [ENTRY],
  bundle: true,
  format: 'iife',
  globalName: 'MGCore',
  platform: 'browser',
  target: 'chrome120',
  minify: true,
  legalComments: 'none',
  charset: 'utf8',
  write: false,
  logLevel: 'warning'
}

/** 在只有 window 的沙箱里执行（和主进程读 kit 的方式一样：不许碰 DOM / MG） */
function evaluate(code, label) {
  const sandbox = { console }
  sandbox.window = sandbox
  vm.createContext(sandbox)
  vm.runInContext(code, sandbox, { filename: label })
  return sandbox
}

// ── 第一遍：打包 → 跑一遍，拿预设表 ────────────────────────────────
const probe = await esbuild.build(common)
const core = evaluate(probe.outputFiles[0].text, 'probe.js').MGCore
if (!core || typeof core !== 'object') throw new Error('打出来的包没有 MGCore')

const BG = core.backgrounds.BACKGROUND_PRESETS
const KINDS = core.particles.PARTICLE_KINDS
const emittersOf = (spec) => (Array.isArray(spec.emitters) && spec.emitters.length ? spec.emitters : [spec.emitter || {}])
const burstOnly = (spec) => emittersOf(spec).every((em) => Array.isArray(em.bursts) && em.bursts.length && em.rate === undefined && !em.prewarm)
const kindNames = Object.keys(KINDS).filter((k) => !KINDS[k].alias)
// 1080p 实测每帧毫秒（tmp-audit/mg-kit-test/core-bench）；没列的背景都 < 2ms。改了背景实现要重新量
const HEAVY_BG = { noiseGradient: 13, aurora: 7, grainient: 7, matrixRain: 5 }
for (const k of Object.keys(HEAVY_BG)) if (!BG[k]) throw new Error(`HEAVY_BG 里的背景「${k}」不存在了`)
// 只列英文名（中文名 / 说明在 BACKGROUND_PRESETS、PARTICLE_KINDS 的 label / doc 里），文档控制在 3.5K 字左右
const bgList = Object.keys(BG).map((k) => `${k}${HEAVY_BG[k] ? '（重）' : ''}`)
const bgWith = (p) => Object.keys(BG).filter((k) => p in BG[k].params)
const burstList = kindNames.filter((k) => burstOnly(KINDS[k].spec))
const streamList = kindNames.filter((k) => !burstOnly(KINDS[k].spec))
const springList = [...core.spring.SPRING_PRESET_NAMES]

// ── 文件头文档（AI 看的 API 说明，mg_reference topic=core）─────────
const DOC = [
  'MGKit.core —— MGCore 确定性动效算法库：程序化背景、粒子、弹簧、缓动、噪声、路径变形 / 路径文字、配色，全是时间的纯函数（任意帧直接算）。依赖：无（常和 GSAP 混用）。',
  '',
  '  <script src="kb-mg://lib/mg/kit/core.js"></script>',
  '  const C = MGKit.core      // 也叫 window.MGCore',
  '',
  '便捷函数（t = 场景秒，不写取 MG.time；w / h / seed / clipSec 不写取 MG.config）：',
  '  C.canvasLayer({ background, particles, draw(ctx, t, env), z: 0, parent, opacity, blend }) → { canvas, ctx }',
  '    铺满画面的 canvas（MG.config 尺寸，DPR 1），自动登记 MG.onRender：每帧清空 → 背景 → draw → 粒子',
  "    background：'预设名' | { preset, …参数, speed, loop }；particles：'预设名' | { preset, at: 秒, emitter: { x, y } } | 数组",
  '    图层按创建顺序叠，垫在父元素原有内容下面；z 给正数（如 10）才盖到内容上面',
  '  C.paintBackground(ctx, 预设名, 参数, { t })   C.drawParticles(ctx, 预设名 | spec, { t })：画到自己的 canvas',
  '  C.interpolate(t, [0, 1, 2], [0, 100, 60], { easing, extrapolateLeft, extrapolateRight })',
  "    easing 一个或每段一个；外推 'clamp'（默认）| 'extend' | 'identity' | 'wrap'；output 也可以是颜色",
  '  C.spring({ t, from: 0, to: 1, preset, stiffness, damping, mass, delay, duration })   duration = 拉伸成正好几秒',
  "  C.ease('power3.out') → (p) => 值；也认 'back.out(1.7)' 'cubic-bezier(.16,1,.3,1)' 'spring(wobbly)' 'steps(6)'",
  '  C.noise2D(seed, x, y) / noise3D(seed, x, y, z) ∈ [-1, 1]   C.wiggle(t, 每秒次数, 幅度, seed)   C.random(seed, i) ∈ [0, 1)',
  '  C.mixColor(a, b, u)（OKLab）   C.env(t)：命名空间原函数要的 MgEnv { w, h, S, t, p, clipSec, seed }',
  '  spring / ease / random 也是命名空间：C.spring.SPRING_PRESETS、C.ease.cubicBezier、C.random.shuffle',
  '',
  '命名空间（原函数，像素 + 秒 + 弧度）：noise color track timeline format fx pose draw data space mesh repeater；常用：',
  '  path.parsePath / pathToSvg / measurePath / trimPath / morphPath / followPath、shapes.shapePath / starPath / ellipsePath（中心 0,0）、',
  '  text.textOnPath / fitText / scrambleText、timeline.distribute（错峰）、format.countText',
  '',
  `背景预设（标「重」的 1080p 每帧 5–13ms，其余 < 2ms）：${bgList.join('、')}`,
  `  配色：多数认 colors（颜色数组）+ base（底色）；单色 color 的是 ${bgWith('color').join('、')}。参数写错会提醒可用的`,
  `粒子·一次爆发（配 at）：${burstList.join('、')}`,
  `粒子·持续 / 常驻：${streamList.join('、')}`,
  '  常改：emitter.x / y（画面比例）/ rate（每秒几个）、spawn.colors（颜色数组）/ size（短边比例）、opacity（整层 0..1）',
  `弹簧预设：${springList.join(' ')}`,
  '',
  '(a) 程序化背景 + 垫底火星，都在 DOM 下面：',
  "  C.canvasLayer({ background: { preset: 'aurora', colors: ['#ff7a18', '#ffd166', '#ff3d6e'], base: '#07060b' }, particles: 'embers' })",
  '(b) 盖在内容上的粒子：2.4 秒礼花',
  "  C.canvasLayer({ z: 5, particles: { preset: 'confettiBurst', at: 2.4, emitter: { x: 0.5, y: 0.62 } } })",
  '(c) 弹簧 / interpolate 推 DOM：',
  "  MG.onFrame((t) => chars.forEach((el, i) => { const at = 0.3 + i * 0.05, s = C.spring({ t, delay: at, preset: 'wobbly' })",
  '    el.style.transform = `translateY(${(1 - s) * 90}px) scale(${0.6 + 0.4 * s})`; el.style.opacity = C.interpolate(t, [at, at + 0.2], [0, 1]) }))',
  '(d) 噪声漂浮 / 形状变形（<path> 放在 <g transform="translate(cx cy)"> 里）/ 路径文字：',
  '  const A = C.shapes.ellipsePath(160, 160), B = C.shapes.starPath(5, 180)',
  '  MG.onFrame((t) => { badge.style.translate = `${C.wiggle(t, 0.5, 14, 1)}px ${C.wiggle(t, 0.5, 14, 2)}px`',
  "    shape.setAttribute('d', C.path.pathToSvg(C.path.morphPath(A, B, C.ease('power2.inOut')(MG.progress(1, 2))))) })",
  "  const ring = C.path.measurePath(C.path.translatePath(C.shapes.ellipsePath(260, 260), 960, 540))   // 或 parsePath('M…')",
  "  C.canvasLayer({ z: 3, draw: (ctx, t) => C.text.textOnPath(ctx, '环形字 · ', ring, { size: 34 }, { fill: '#fff' }, { startOffset: t * 90, loop: true }) })"
]

const docBody = DOC.join('\n')
if (docBody.includes(END)) throw new Error('文档里出现了注释结束符，mgKitDoc 会截断')
const banner = [
  '/**',
  ...DOC.map((line) => (line ? ` * ${line}` : ' *')),
  ' ' + END,
  `/* 生成文件：scripts/build-mg-core.mjs 从 packages/preview-engine/src/mg（入口 htmlFacade.ts）打包，不要手改；改源码后 npm run build:mg-core ${END}`
].join('\n')

// ── 第二遍：带文件头 / 尾正式打包 ──────────────────────────────────
const built = await esbuild.build({ ...common, banner: { js: banner }, footer: { js: FOOTER } })
const code = built.outputFiles[0].text.replace(/\r\n/g, '\n')

// 自检：能编译、能在只有 window 的沙箱里跑、挂上了 MGKit.core、文档能被 mgKitDoc 的写法读出来
new vm.Script(code, { filename: 'core.js' })
const box = evaluate(code, 'core.js')
if (!box.MGKit || box.MGKit.core !== box.MGCore) throw new Error('core.js 没有挂到 window.MGKit.core')
const doc = /^\s*\/\*\*([\s\S]*?)\*\//.exec(code)
if (!doc || !doc[1].includes('MGKit.core ——')) throw new Error('文件头文档读不出来')

const prev = await readFile(OUT, 'utf8').catch(() => null)
await writeFile(OUT, code, 'utf8')

const keys = Object.keys(box.MGCore)
const spaces = keys.filter((k) => typeof box.MGCore[k] === 'object')
const callables = keys.filter((k) => typeof box.MGCore[k] === 'function')
const kb = (n) => `${(n / 1024).toFixed(1)} KB`
console.log(`✓ ${relative(ROOT, OUT).replace(/\\/g, '/')}  ${kb(Buffer.byteLength(code))}（gzip ${kb(zlib.gzipSync(code).length)}）${prev === code ? '，内容没变' : ''}`)
console.log(`  文档 ${docBody.length} 字：背景 ${bgList.length} 种、粒子 ${kindNames.length} 种（一次 ${burstList.length} / 持续 ${streamList.length}）、弹簧 ${springList.length} 个`)
console.log(`  命名空间 ${spaces.length}：${spaces.join(' ')}`)
console.log(`  函数 ${callables.length}：${callables.join(' ')}`)
