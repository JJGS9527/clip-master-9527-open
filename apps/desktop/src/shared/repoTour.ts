/**
 * 宣传展示 风格 45「GitHub 项目推荐」的主进程 / 渲染进程共用部分：
 * - 仓库地址解析（owner/repo、github.com 链接、git@ 地址都认）；
 * - 仓库资料（GitHub 接口）和网页录制（隐藏窗口分屏截图 + 元素位置）的请求 / 返回类型；
 * - 常见开源协议的白话说明（协议镜头的「可以 / 要做到 / 不可以」三栏直接用它，模型不用凭记忆编）。
 *
 * 主进程实现在 main/repoTour.ts，工具在 renderer/src/lib/githubTourTools.ts，画面在 resources/mg/kit/githubtour.js。
 */

export type RepoRef = { owner: string; name: string; fullName: string; url: string }

/** 「remotion-dev/remotion」「https://github.com/remotion-dev/remotion/tree/main」「git@github.com:a/b.git」→ owner / name */
export function parseRepoRef(input: unknown): RepoRef | null {
  const raw = typeof input === 'string' ? input.trim() : ''
  if (!raw) return null
  const m =
    /github\.com[/:]([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?(?:[/?#].*)?$/i.exec(raw) ?? /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?$/.exec(raw)
  if (!m) return null
  const owner = m[1]
  const name = m[2]
  if (!owner || !name || owner === '.' || name === '.' || /^(topics|search|orgs|users|settings|marketplace|explore)$/i.test(owner)) return null
  return { owner, name, fullName: `${owner}/${name}`, url: `https://github.com/${owner}/${name}` }
}

/** 75180 → 「7.5 万」；999 → 「999」；1234 → 「1234」 */
export function zhCount(n: number): string {
  if (!Number.isFinite(n)) return ''
  if (n >= 1e8) return `${(n / 1e8).toFixed(n >= 1e9 ? 0 : 1).replace(/\.0$/, '')} 亿`
  if (n >= 1e4) return `${(n / 1e4).toFixed(n >= 1e5 ? 0 : 1).replace(/\.0$/, '')} 万`
  return String(Math.round(n))
}

/** 75180 → 「75.2k」（GitHub 页面上的写法） */
export function enCount(n: number): string {
  if (!Number.isFinite(n)) return ''
  if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}m`
  if (n >= 1e3) return `${(n / 1e3).toFixed(1).replace(/\.0$/, '')}k`
  return String(Math.round(n))
}

export type RepoInfoRequest = {
  repo: string
  /** README 最多返回多少字（默认 6000，上限 20000） */
  readmeChars?: number
}

export type RepoInfo = RepoRef & {
  description: string
  homepage: string
  stars: number
  forks: number
  watchers: number
  openIssues: number
  language: string
  /** 语言占比（百分比，从大到小，最多 6 个） */
  languages: Array<{ name: string; percent: number }>
  topics: string[]
  license: { spdx: string; name: string }
  createdAt: string
  pushedAt: string
  archived: boolean
  defaultBranch: string
  latestRelease?: { tag: string; name: string; publishedAt: string }
  /** 仓库主人头像（下载到本地的文件） */
  avatarPath?: string
}

export type RepoInfoResult = {
  ok: boolean
  message: string
  info?: RepoInfo
  /** README 正文（Markdown 原文，截断到 readmeChars） */
  readme?: string
  readmeChars?: number
  /** README 里的标题（# / ## / ###） */
  readmeHeadings?: string[]
  /** LICENSE 文件原文（前 4000 字）：自定义协议一定要读它 */
  licenseText?: string
  /** 接口没拿到、改从网页上读的字段 */
  fallback?: string[]
}

export type TourPageRequest = {
  url: string
  /** GitHub 页面的配色：light（默认）/ dark；别的网站跟系统 */
  theme?: 'light' | 'dark'
  /** 最多录几屏（GitHub 默认 8，别的网站默认 5，上限 12） */
  maxScreens?: number
  /** true = 不用缓存，重新打开录一遍 */
  refresh?: boolean
}

/** 页面上一个能被镜头指到的东西（坐标是 CSS 像素，相对整页左上角） */
export type TourTarget = { id: string; kind: string; text: string; x: number; y: number; w: number; h: number }

export type TourTile = { path: string; /** 这一屏的顶边在整页里的位置（CSS 像素） */ y: number; /** 图片像素 */ w: number; h: number }

/**
 * 一屏真录像：录网页时发现这一屏上有东西在动（首屏动画、示例视频、README 里的 GIF），就按 30 帧录几秒。
 * 和同一屏的截图（TourTile）一样大、一样的位置，画面里盖在截图上面循环播。
 */
export type TourLive = { path: string; y: number; w: number; h: number; sec: number }

/**
 * 项目的示例（开场快剪用）：官网 / README 里的示例视频、GIF、大图，网页上录下来的动画，用户另给的视频 / 网页。
 * 视频都转成了 H.264（带透明的贴在页面底色上），图片原样。
 */
export type TourExample = {
  kind: 'video' | 'image'
  path: string
  /** 视频的第一帧（JPEG），作品墙上用 */
  poster?: string
  w: number
  h: number
  sec?: number
  /** 这个示例是什么（图片 alt / 旁边的标题 / 用户写的） */
  label: string
  /** 哪来的：site 官网 / readme / live 网页录像 / user 用户给的 */
  from: 'site' | 'readme' | 'live' | 'user'
  src?: string
}

export type TourExampleRequest = {
  url: string
  label?: string
  /** 网页录几秒（默认 6） */
  sec?: number
  theme?: 'light' | 'dark'
  /** 网页加载好（画面亮起来、请求停下）之后再多等几秒才开始录（0–10，默认 0：要等开场动画放完的页面用） */
  wait?: number
}
export type TourExampleResult = { ok: boolean; message: string; example?: TourExample }

export type TourPageResult = {
  ok: boolean
  message: string
  url: string
  finalUrl?: string
  title?: string
  siteName?: string
  description?: string
  /** 视口（CSS 像素）：录制时浏览器窗口里网页的宽和高 */
  width?: number
  viewH?: number
  /** 图片像素 / CSS 像素 */
  scale?: number
  /** 录下来的那一段有多高（CSS 像素） */
  height?: number
  scrollHeight?: number
  bg?: string
  tiles?: TourTile[]
  /** 会动的那几屏的真录像 */
  live?: TourLive[]
  /** 页面上找到的示例（视频 / GIF / 大图，已下载转好） */
  examples?: TourExample[]
  targets?: TourTarget[]
  /** 网站图标（本地文件，可能没有） */
  faviconPath?: string
  cached?: boolean
  ms?: number
}

/** 常见开源协议的白话说明：协议镜头的三栏 + 一句「要注意」 */
export type LicenseGuide = { spdx: string; name: string; kind: 'permissive' | 'copyleft' | 'weak-copyleft' | 'public-domain' | 'source-available' | 'content' | 'custom'; short: string; allow: string[]; must: string[]; deny: string[]; note: string }

const G = (spdx: string, name: string, kind: LicenseGuide['kind'], short: string, allow: string[], must: string[], deny: string[], note: string): LicenseGuide => ({ spdx, name, kind, short, allow, must, deny, note })

const PERMISSIVE_ALLOW = ['商用', '修改', '分发', '私用']

export const LICENSE_GUIDES: Readonly<Record<string, LicenseGuide>> = {
  MIT: G('MIT', 'MIT 协议', 'permissive', '最宽松的协议之一：随便用，留个署名就行', PERMISSIVE_ALLOW, ['保留原作者的版权声明和协议全文'], ['作者不提供任何担保', '出了问题作者不担责'], '可以拿去做闭源的商业产品，只要在代码或说明里保留原来的 MIT 声明'),
  'Apache-2.0': G('Apache-2.0', 'Apache 2.0 协议', 'permissive', '宽松的商业友好协议，还带专利授权', [...PERMISSIVE_ALLOW, '专利授权'], ['保留版权声明和协议全文', '改过的文件要注明改动', '原项目有 NOTICE 文件要一起带上'], ['不能用原项目的商标、名字做宣传', '不提供担保'], '比 MIT 多了专利保护：贡献者自动授予专利使用权；起诉别人专利侵权的会失去授权'),
  'BSD-3-Clause': G('BSD-3-Clause', 'BSD 3 条款协议', 'permissive', '和 MIT 差不多宽松', PERMISSIVE_ALLOW, ['保留版权声明和协议全文'], ['不能用原作者或贡献者的名字给你的产品背书', '不提供担保'], '可以闭源商用；宣传时别说「某某官方出品」'),
  'BSD-2-Clause': G('BSD-2-Clause', 'BSD 2 条款协议', 'permissive', '和 MIT 一样宽松', PERMISSIVE_ALLOW, ['保留版权声明和协议全文'], ['不提供担保'], '可以闭源商用'),
  ISC: G('ISC', 'ISC 协议', 'permissive', '和 MIT 几乎一样，写得更短', PERMISSIVE_ALLOW, ['保留版权声明和许可声明'], ['不提供担保'], '可以闭源商用'),
  '0BSD': G('0BSD', '零条款 BSD 协议', 'public-domain', '连署名都不用', PERMISSIVE_ALLOW, ['没有要求'], ['不提供担保'], '等于放弃权利，随便用'),
  'BSL-1.0': G('BSL-1.0', 'Boost 软件协议', 'permissive', '宽松协议，发二进制时连声明都不用带', PERMISSIVE_ALLOW, ['分发源码时保留协议全文'], ['不提供担保'], '可以闭源商用'),
  Zlib: G('Zlib', 'zlib 协议', 'permissive', '宽松协议', PERMISSIVE_ALLOW, ['改过的版本要标明不是原版', '源码里保留声明'], ['不能谎称是自己写的原版', '不提供担保'], '可以闭源商用'),
  'GPL-3.0': G('GPL-3.0', 'GPL 3.0 协议', 'copyleft', '强「传染性」的开源协议：用了它的程序发出去也得开源', ['商用', '修改', '分发', '专利授权', '私用'], ['分发时必须公开完整源码', '衍生作品也要用 GPL 3.0', '保留版权声明、注明修改'], ['不能闭源分发', '不能加额外限制（比如锁死硬件不让装改过的版本）', '不提供担保'], '只在公司内部用、不对外分发不受影响；一旦把含它的软件卖给 / 发给别人，就要把整个程序的源码一起给'),
  'GPL-2.0': G('GPL-2.0', 'GPL 2.0 协议', 'copyleft', '强「传染性」的开源协议：用了它的程序发出去也得开源', ['商用', '修改', '分发', '私用'], ['分发时必须公开完整源码', '衍生作品也要用 GPL 2.0', '保留版权声明、注明修改'], ['不能闭源分发', '不提供担保'], 'Linux 内核用的就是它；内部使用不受影响，对外分发就要开源'),
  'AGPL-3.0': G('AGPL-3.0', 'AGPL 3.0 协议', 'copyleft', '最严的开源协议：连「放在服务器上给别人用」也算分发', ['商用', '修改', '分发', '专利授权', '私用'], ['分发或通过网络提供服务时，都要公开完整源码', '衍生作品也要用 AGPL 3.0', '保留版权声明、注明修改'], ['不能闭源做成网站 / SaaS 服务', '不提供担保'], '拿它改一改做成在线服务卖钱，也必须把服务端源码开放；很多公司的法务直接禁用 AGPL'),
  'LGPL-3.0': G('LGPL-3.0', 'LGPL 3.0 协议', 'weak-copyleft', '「宽松版 GPL」：当库用可以闭源，改库本身要开源', ['商用', '修改', '分发', '专利授权', '私用'], ['修改了这个库本身，要公开修改后的库源码', '用户要能替换成自己编译的库版本', '保留声明'], ['不能把库本身闭源', '不提供担保'], '动态链接调用它，你自己的程序可以闭源；静态链接要多留意'),
  'LGPL-2.1': G('LGPL-2.1', 'LGPL 2.1 协议', 'weak-copyleft', '「宽松版 GPL」：当库用可以闭源，改库本身要开源', ['商用', '修改', '分发', '私用'], ['修改了这个库本身，要公开修改后的库源码', '保留声明'], ['不能把库本身闭源', '不提供担保'], '动态链接调用它，你自己的程序可以闭源'),
  'MPL-2.0': G('MPL-2.0', 'Mozilla 2.0 协议', 'weak-copyleft', '按文件算的开源义务：改了它的哪个文件，就开源哪个文件', ['商用', '修改', '分发', '专利授权', '私用'], ['改过的 MPL 文件要公开源码', '保留版权声明'], ['不能用商标', '不提供担保'], '自己新写的文件可以闭源，和 MPL 代码放在一个项目里也没关系'),
  'EPL-2.0': G('EPL-2.0', 'Eclipse 2.0 协议', 'weak-copyleft', '按模块算的开源义务', ['商用', '修改', '分发', '专利授权', '私用'], ['改过的 EPL 代码要公开源码', '保留声明'], ['不提供担保'], '自己独立的模块可以用别的协议'),
  Unlicense: G('Unlicense', 'Unlicense（公有领域）', 'public-domain', '作者放弃所有权利，等于公有领域', PERMISSIVE_ALLOW, ['没有要求'], ['不提供担保'], '随便用，不用署名'),
  'CC0-1.0': G('CC0-1.0', 'CC0 1.0（公有领域）', 'public-domain', '作者放弃所有权利，等于公有领域', PERMISSIVE_ALLOW, ['没有要求'], ['不授予商标和专利权', '不提供担保'], '常见于数据集、图标、文档'),
  WTFPL: G('WTFPL', 'WTFPL 协议', 'public-domain', '想干嘛就干嘛', PERMISSIVE_ALLOW, ['没有要求'], ['不提供担保'], '有的公司法务不认这个协议，商用前问一下'),
  'CC-BY-4.0': G('CC-BY-4.0', 'CC BY 4.0（知识共享署名）', 'content', '内容类协议：署名就能商用', ['商用', '修改', '分发'], ['注明作者和出处', '说明改过什么'], ['不能暗示原作者认可你'], '多用于文档、图片、数据，不太适合代码'),
  'CC-BY-SA-4.0': G('CC-BY-SA-4.0', 'CC BY-SA 4.0（署名 · 相同方式共享）', 'content', '内容类协议：署名 + 改编作品也要用同样的协议', ['商用', '修改', '分发'], ['注明作者和出处', '改编作品用同样的协议发布'], ['不能换成更严的协议'], '维基百科用的就是它'),
  'CC-BY-NC-4.0': G('CC-BY-NC-4.0', 'CC BY-NC 4.0（署名 · 非商业）', 'content', '只能非商业使用', ['修改', '分发', '个人学习'], ['注明作者和出处'], ['不能商用'], '做付费产品、接商单都不行'),
  'SSPL-1.0': G('SSPL-1.0', 'SSPL 协议', 'source-available', '源码公开但不是 OSI 认可的开源协议', ['自己用', '修改'], ['拿它提供云服务时，要公开整个服务栈的源码'], ['基本等于不能拿去做云托管服务卖'], 'MongoDB 用过；云厂商最怕这一条'),
  'BUSL-1.1': G('BUSL-1.1', 'BSL 1.1（商业源码协议）', 'source-available', '源码看得到，但生产环境商用有限制，到期才转成开源协议', ['看源码', '开发和测试', '附加授权里允许的用途'], ['生产环境使用前看清附加使用授权（Additional Use Grant）'], ['超出附加授权的商用要买授权'], '每个版本过了「变更日期」（Change Date，通常 4 年）会自动转成写明的开源协议'),
  'Elastic-2.0': G('Elastic-2.0', 'Elastic License 2.0', 'source-available', '源码公开，但不能拿去做托管服务卖', ['商用', '修改', '分发', '私用'], ['保留协议和声明'], ['不能作为托管 / 托管服务提供给别人', '不能绕过许可证密钥功能'], '不是 OSI 认可的开源协议')
}

/** GitHub 接口给的 spdx（NOASSERTION = 识别不出来，多半是自定义协议）→ 白话说明；认不出返回自定义协议的说明 */
export function licenseGuideOf(spdx: string, name = ''): LicenseGuide {
  const key = String(spdx || '').trim()
  const alias: Record<string, string> = {
    'GPL-3.0-only': 'GPL-3.0', 'GPL-3.0-or-later': 'GPL-3.0', 'GPL-2.0-only': 'GPL-2.0', 'GPL-2.0-or-later': 'GPL-2.0',
    'AGPL-3.0-only': 'AGPL-3.0', 'AGPL-3.0-or-later': 'AGPL-3.0', 'LGPL-3.0-only': 'LGPL-3.0', 'LGPL-3.0-or-later': 'LGPL-3.0',
    'LGPL-2.1-only': 'LGPL-2.1', 'LGPL-2.1-or-later': 'LGPL-2.1', 'BSD-3-Clause-Clear': 'BSD-3-Clause'
  }
  const hit = LICENSE_GUIDES[key] ?? LICENSE_GUIDES[alias[key] ?? '']
  if (hit) return hit
  const label = name && !/^other$/i.test(name) ? name : '自定义协议'
  return G(key || 'NOASSERTION', label, 'custom', '不是常见的开源协议：能不能商用、要不要付费，全看它自己的 LICENSE 原文', ['以 LICENSE 原文为准'], ['用之前读完 LICENSE 原文'], ['原文没写允许的，默认不允许'], '这类项目常见「个人免费、公司收费」或「非商用免费」，用在商业项目前一定先看清楚')
}
