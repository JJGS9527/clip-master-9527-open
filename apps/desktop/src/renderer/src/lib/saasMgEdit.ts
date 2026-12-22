/**
 * 三维 MG 模板（三维动效 风格6 的 3D 产品镜头，eb7p-mg-* / fx-eb7p-mg-*）放上时间线以后的「改字 / 改外观」。
 *
 * 动效 / 视频效果窗口里的那 5 条只是入口：双击就按模板默认参数渲染成视频片段（saasMg.ts），面板上没有参数可调。
 * 真正的参数在 MG 场景里（scene.json 的 params，模板 HTML 读 MG.params）。这里给每个模板列出能改的字段，
 * 属性面板（SaasMgSceneSection.tsx）选中这段视频时按它出输入框，点「重新渲染」走
 * write_mg_scene（同一个 sceneId + template + 改过的 params / duration）→ render_mg_scene（place:'replace'，原位换掉）。
 *
 * 字段表和 resources/mg/examples/<example>.html 头注释里的参数说明对齐；截图类（screens / screen / photo.src / grid.images）
 * 要素材，留给 AI 对话（write_mg_scene 的 assets）。纯函数、不碰 store：自检 tmp-audit/saas-mg-edit-test.mjs 直接打包它跑。
 */
import { saasMgTemplate, type SaasMgTemplate } from '@kb/preview-engine'

export type SaasMgField =
  | { path: string; label: string; kind: 'text' }
  /** 字符串数组，一行一个 */
  | { path: string; label: string; kind: 'list'; max: number; placeholder?: string }
  | { path: string; label: string; kind: 'select'; options: ReadonlyArray<readonly [string, string]> }
  | { path: string; label: string; kind: 'color' }

const PHONE_FINISH = [
  ['steel', '钢色'],
  ['titanium', '深空钛'],
  ['natural', '原色钛'],
  ['white', '白色'],
  ['black', '黑色']
] as const
const GLASS_ICONS = [
  ['scissors', '剪刀'],
  ['play', '播放'],
  ['sparkles', '星光'],
  ['wand', '魔棒']
] as const
const CARD_ICONS = [['caption', '字幕'], ['music', '音符'], ...GLASS_ICONS] as const

const shotLines = (n: number): SaasMgField[] =>
  Array.from({ length: n }, (_, i) => [
    { path: `lines.${i}.kicker`, label: `镜头 ${i + 1} · 角落小标题`, kind: 'text' as const },
    { path: `lines.${i}.text`, label: `镜头 ${i + 1} · 角落那句话`, kind: 'text' as const }
  ]).flat()

/** 每个模板能在属性面板里改的字段（key = SAAS_MG_TEMPLATES 的 key） */
export const SAAS_MG_FIELDS: Readonly<Record<string, ReadonlyArray<SaasMgField>>> = {
  'phone-macro': [
    ...shotLines(3),
    { path: 'tagline', label: '收尾标语', kind: 'text' },
    { path: 'brand', label: '品牌名', kind: 'text' },
    { path: 'finish', label: '手机外壳', kind: 'select', options: PHONE_FINISH }
  ],
  'laptop-dolly': [
    ...shotLines(2),
    { path: 'title', label: '收尾标题', kind: 'text' },
    { path: 'subtitle', label: '收尾副标题', kind: 'text' },
    {
      path: 'finish',
      label: '笔记本外壳',
      kind: 'select',
      options: [
        ['space', '深空黑'],
        ['silver', '银色']
      ]
    }
  ],
  'keynote-type': [
    {
      path: 'theme',
      label: '配色',
      kind: 'select',
      options: [
        ['light', '浅色'],
        ['dark', '深色']
      ]
    },
    { path: 'kicker', label: '眉题', kind: 'text' },
    { path: 'name', label: '产品名', kind: 'text' },
    { path: 'lines', label: '逐词浮现的句子（一行一句，最多 3 句）', kind: 'list', max: 3 },
    { path: 'roller.lead', label: '滚轮句 · 前半句', kind: 'text' },
    { path: 'roller.words', label: '滚轮句 · 滚动的词（一行一个）', kind: 'list', max: 6 },
    { path: 'chip.before', label: '胶囊句 · 胶囊前的字', kind: 'text' },
    {
      path: 'chip.icon',
      label: '胶囊图标',
      kind: 'select',
      options: [
        ['scissors', '剪刀'],
        ['sparkles', '星光'],
        ['wand', '魔棒'],
        ['music', '音符'],
        ['bolt', '闪电']
      ]
    },
    { path: 'chip.label', label: '胶囊里的字', kind: 'text' },
    { path: 'chip.after', label: '胶囊句 · 胶囊后的字', kind: 'text' },
    { path: 'photo.text', label: '满屏图片上的字', kind: 'text' },
    { path: 'grid.text', label: '缩略图墙中间的字', kind: 'text' },
    { path: 'end.title', label: '收尾大字', kind: 'text' },
    { path: 'end.sub', label: '收尾小字', kind: 'text' }
  ],
  'liquid-glass': [
    { path: 'slide', label: '玻璃滑块上的字', kind: 'text' },
    { path: 'icon', label: '滑块圆钮图标', kind: 'select', options: GLASS_ICONS },
    ...[0, 1, 2].flatMap((i): SaasMgField[] => [
      { path: `cards.${i}.label`, label: `卡片 ${i + 1} · 文字`, kind: 'text' },
      { path: `cards.${i}.icon`, label: `卡片 ${i + 1} · 图标`, kind: 'select', options: CARD_ICONS },
      { path: `cards.${i}.color`, label: `卡片 ${i + 1} · 玻璃颜色`, kind: 'color' }
    ]),
    { path: 'petals', label: '花瓣颜色（一行一个 #色值，留空 = 默认八色）', kind: 'list', max: 12, placeholder: '#ff6b6b\n#ff9f43\n…' },
    { path: 'appLabel', label: '应用图标下的名字', kind: 'text' },
    { path: 'tagline', label: '收尾标语', kind: 'text' }
  ],
  'launch-x': [
    { path: 'intro', label: '开头那行小字', kind: 'text' },
    { path: 'words', label: '虚线圆里换的词（一行一个，3 个）', kind: 'list', max: 3 },
    { path: 'brand', label: '品牌名', kind: 'text' },
    { path: 'finish', label: '手机外壳', kind: 'select', options: PHONE_FINISH }
  ]
}

/** 时长可调范围（模板原长的 0.5–2 倍：saas3d.js 的 base 整体变速，音效时间一起换算） */
export function saasMgDurationRange(t: SaasMgTemplate): { min: number; max: number } {
  return { min: Math.round(t.sec * 0.5 * 10) / 10, max: Math.round(t.sec * 2 * 10) / 10 }
}

/** 写进场景 notes 的那句（以后认模板靠它；老场景没有，就按名字认） */
export function saasMgSceneNote(t: SaasMgTemplate): string {
  return `3D 产品镜头 · 模板 ${t.example}（选中这段视频，属性面板里改字 / 外观后点「重新渲染」）`
}

/**
 * 这个 MG 场景是哪个三维 MG 模板出的：notes 里写了「模板 <示例名>」的直接认；
 * 没写的（老工程）看名字：面板入口叫「SaaS·3D·<中文名>」，编排工具 叫「<片名>·3D·<中文名>」。
 */
export function saasMgTemplateOfScene(meta: { name?: string; notes?: string } | null | undefined): SaasMgTemplate | undefined {
  if (!meta) return undefined
  const m = /模板\s+([a-z0-9-]+)/i.exec(meta.notes ?? '')
  if (m) {
    const t = saasMgTemplate(m[1])
    if (t) return t
  }
  const name = String(meta.name ?? '').trim()
  const cn = /3D·(.+)$/.exec(name)?.[1]?.trim()
  if (!cn) return undefined
  return ['phone-macro', 'laptop-dolly', 'keynote-type', 'liquid-glass', 'launch-x'].map((k) => saasMgTemplate(k)).find((t) => t?.cn === cn)
}

type Raw = Record<string, unknown>

const isIndex = (k: string): boolean => /^\d+$/.test(k)

export function getParamPath(obj: unknown, path: string): unknown {
  let cur: unknown = obj
  for (const k of path.split('.')) {
    if (cur === null || cur === undefined) return undefined
    if (Array.isArray(cur)) cur = isIndex(k) ? cur[Number(k)] : undefined
    else if (typeof cur === 'object') cur = (cur as Raw)[k]
    else return undefined
  }
  return cur
}

/** 不改原对象：沿路径复制一份再写；数组按下标，中间缺的格子补空对象（模板对空格子是跳过的） */
export function setParamPath(obj: Raw, path: string, value: unknown): Raw {
  const keys = path.split('.')
  const write = (node: unknown, i: number): unknown => {
    const k = keys[i]
    const last = i === keys.length - 1
    const nextIsIndex = !last && isIndex(keys[i + 1])
    if (isIndex(k)) {
      const arr = Array.isArray(node) ? [...node] : []
      const at = Number(k)
      while (arr.length < at) arr.push({})
      arr[at] = last ? value : write(arr[at] ?? (nextIsIndex ? [] : {}), i + 1)
      return arr
    }
    const base: Raw = node && typeof node === 'object' && !Array.isArray(node) ? { ...(node as Raw) } : {}
    base[k] = last ? value : write(base[k] ?? (nextIsIndex ? [] : {}), i + 1)
    return base
  }
  return write(obj, 0) as Raw
}

/**
 * 面板编辑用的那份参数：去掉素材映射（__assets / __assetIds 由 write_mg_scene 沿用上一版），
 * 「镜头小字」lines 里写成纯字符串的（AI 有时这样传）换成 { kicker, text }，面板才能分开改两格。
 */
export function saasMgDraft(t: SaasMgTemplate, params: Raw | undefined): Raw {
  const out: Raw = { ...(params ?? {}) }
  delete out.__assets
  delete out.__assetIds
  if ((t.key === 'phone-macro' || t.key === 'laptop-dolly') && Array.isArray(out.lines)) {
    out.lines = out.lines.map((l) => (typeof l === 'string' ? { kicker: '', text: l } : l))
  }
  return out
}

/** 列表字段：多行文字 ↔ 字符串数组（空行去掉，最多 max 个） */
export function listFromText(text: string, max: number): string[] {
  return text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, max)
}
export function textFromList(value: unknown): string {
  return Array.isArray(value) ? value.map((v) => String(v ?? '')).join('\n') : typeof value === 'string' ? value : ''
}

/** 两份参数里有哪些字段不一样（只比面板上列出来的字段） */
export function saasMgChanged(t: SaasMgTemplate, a: Raw, b: Raw): string[] {
  return (SAAS_MG_FIELDS[t.key] ?? []).filter((f) => JSON.stringify(getParamPath(a, f.path) ?? null) !== JSON.stringify(getParamPath(b, f.path) ?? null)).map((f) => f.path)
}
