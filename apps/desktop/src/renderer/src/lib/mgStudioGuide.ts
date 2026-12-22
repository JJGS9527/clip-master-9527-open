/**
 * 分镜层 MGStudio 给 AI 的参考：从主进程沙箱拿目录（resources/mg/kit/studio*.js 注册的主题 / 版式 / 组件 / 转场…）现拼文档，
 * 所以组件加了参数、主题换了颜色，文档自动跟着变，不会和代码对不上。
 */
import type { MgStudioCatalog, MgStudioProp } from '../../../shared/mgScene'

let cached: Promise<MgStudioCatalog | null> | null = null

/** 目录（整个会话缓存；拿不到返回 null，文档退回静态说明） */
export function studioCatalog(): Promise<MgStudioCatalog | null> {
  if (!cached)
    cached = window.desktop
      .mgStudio({ action: 'catalog' })
      .then((r) => (r.ok && r.catalog ? r.catalog : null))
      .catch(() => null)
  return cached
}
export function resetStudioCatalog(): void {
  cached = null
}

/** 分镜写法（和 compose_mg_scene 的工具说明互补：那边讲参数，这里讲怎么排得好看） */
export const STUDIO_HOWTO = `# 分镜模式（compose_mg_scene）
只写 JSON 分镜，不写代码：主题决定配色 / 字体 / 背景质感 / 动效性格 / 默认转场 / 音效；版式决定元素放哪；组件决定元素怎么画、怎么动。

## 一个场景怎么拆
- 一个场景 = 一段旁白（10–25 秒）= 2–5 个镜头；一个镜头只讲一件事（一个标题 + 一个主画面），3–6 秒。
- 镜头时长跟着旁白句子走：配音返回的句子时间 → 每个镜头 dur 取那一两句的长度；元素的 at 对准关键词出现的时间（相对镜头开头）。
- 一条片子所有场景用**同一个主题**（同一个背景、同一个强调色）；换章节用 chapter 组件或不同的 bg 变体，不要换主题。
- 每个镜头都要有「主角」：大标题 / 大数字 / 地图 / 插画 / 图表，其余是配角。纯文字镜头控制在三分之一以内，多用 map / illustration / stat / bars / timeline / compare / image。

## 版式怎么选
- title：开场、章节、金句（配一个印章 / 插画 / 数字放另一侧）
- split：讲解最常用，一边字一边画（地图 / 图片 / 图表 / 插画）；side:"left" 画面放左边，相邻镜头左右交替更有节奏
- visual：地图、图片铺满全屏，字压在左下角
- stack：上标题下图表 / 时间轴 / 步骤
- grid：2–4 个同类（几个 stat、几个 icon）；full：compare / timeline / chapter / end 这类整块组件
- 不写 layout 会按元素自动选（通常就对）

## 让画面「像设计过」的写法
- 文字要短：标题 ≤ 8 字最好，正文 ≤ 30 字；**重点** 标强调色，==关键词== 会被荧光笔划出。
- 数字一定用 stat / bars / progress（会滚动、会配音效），不要写在正文里。
- 地图：map 写地名就行（长安 / 敦煌 / 撒马尔罕…内置地名表），highlight 写省名会合并成一片疆域，从 capital 扩散出来；中国范围高亮要 china 数据包（mg_data）。
- 插画：illustration 写中文概念（长城 / 骆驼 / 船 / 书 / 钱 / 芯片…），线条会一笔笔画出来；纸感主题自动变成手绘墨线。
- 镜头运动（camera）和转场（transition）不写就用主题默认的；要强调一下用 camera:"zoom" 或 "shake"，换话题用和平时不一样的转场。
- 装饰：ghost（巨大的淡字底纹）、particles（浮尘 / 火星 / 飘雪）、frame（取景角标）放进 items 就行，会铺在内容后面 / 前面。

## 例：历史科普一场（paper-ink）
{ "theme": "paper-ink", "shots": [
  { "dur": 4, "items": [ { "type": "kicker", "text": "第二章 · 大一统" }, { "type": "title", "text": "秦，一统天下" }, { "type": "seal", "text": "一统" }, { "type": "illustration", "icons": ["长城", "马", "剑"], "labels": ["修长城", "车同轨", "收兵器"], "arrange": "scene" }, { "type": "ghost", "text": "秦" } ] },
  { "dur": 5, "layout": "visual", "items": [ { "type": "map", "scope": "china", "highlight": ["陕西", "甘肃", "河南", "山西", "河北", "山东"], "label": "秦", "capital": "咸阳" }, { "type": "kicker", "text": "公元前 221 年" }, { "type": "title", "text": "车同轨，书同文", "size": "h2" } ] },
  { "dur": 4.5, "items": [ { "type": "title", "text": "选官制度的演变", "size": "h2" }, { "type": "timeline", "events": [ { "time": "汉", "title": "察举制" }, { "time": "隋", "title": "科举开创" }, { "time": "1905", "title": "废科举" } ], "active": 1 } ] },
  { "dur": 4, "items": [ { "type": "stat", "value": 1300, "unit": "年", "label": "科举延续了" } ] }
] }

## 改分镜
compose_mg_scene 传同一个 sceneId + 完整的新 spec（只改要改的镜头，其余原样抄回去）。返回的「分镜问题」逐条改；「画面检查」里是机器查出来的出框 / 重叠 / 空白。
`

const PROP_TYPE_ZH: Record<string, string> = { text: '文字', string: '字符串', number: '数字', boolean: '是否', enum: '可选值', list: '列表', array: '数组', object: '对象', color: '颜色', icon: '图标名', asset: '素材名' }

function propLine(key: string, d: MgStudioProp): string {
  const bits: string[] = [PROP_TYPE_ZH[d.type] ?? d.type]
  if (d.required) bits.push('必填')
  if (d.options?.length) bits.push(d.options.join(' | '))
  if (d.default !== undefined && d.default !== '') bits.push(`默认 ${JSON.stringify(d.default)}`)
  if (d.max != null && d.type === 'text') bits.push(`≤${d.max} 字`)
  else if (d.min != null || d.max != null) bits.push(`${d.min ?? ''}–${d.max ?? ''}`)
  return `    ${key}（${bits.join('，')}）${d.desc ? '：' + d.desc : ''}`
}

/** mg_reference topic=studio：name 不写 = 总览；name = 组件 / 主题 / 版式名 = 详情；query = 按用途找组件 */
export async function studioReference(name?: string, query?: string): Promise<Record<string, unknown>> {
  const cat = await studioCatalog()
  if (!cat) return { ok: true, topic: 'studio', content: STUDIO_HOWTO + '\n（组件目录暂时拿不到：分镜层没载入）' }
  const key = (name ?? '').trim()
  if (key) {
    const low = key.toLowerCase()
    const comp = cat.components.find((c) => c.type === low || c.aliases.some((a) => a.toLowerCase() === low))
    if (comp) {
      const lines = [
        `# 组件 ${comp.type}（${comp.title}，${comp.role === 'text' ? '文字类' : comp.role === 'data' ? '数据类' : comp.role === 'full' ? '整块' : comp.role === 'decor' ? '装饰' : '画面类'}）`,
        comp.desc,
        comp.aliases.length ? `别名：${comp.aliases.join('、')}` : '',
        '参数：',
        ...Object.entries(comp.props).map(([k, d]) => propLine(k, d)),
        '通用字段：at（相对镜头开头第几秒入场）、dur（入场时长）、enter / exit（入场 / 出场预设）、slot（放进版式哪一格）',
        comp.example ? `例：${JSON.stringify(comp.example)}` : '',
        comp.prefer ? `一个镜头只有它一个画面元素时建议版式：${comp.prefer}` : ''
      ]
      return { ok: true, topic: 'studio', name: comp.type, content: lines.filter(Boolean).join('\n') }
    }
    const th = cat.themes.find((t) => t.name === low || t.title === key)
    if (th) {
      const content = [
        `# 主题 ${th.name}（${th.title}）`,
        th.desc,
        `适合：${th.mood.join('、')}；${th.dark ? '暗底' : '浅底'}；动效节奏 ${th.tempo}；默认转场 ${th.transition}；镜头运动 ${th.camera}`,
        `颜色：${Object.entries(th.tokens).map(([k, v]) => `${k} ${v}`).join('，')}（palette 可以覆盖）`,
        th.backgrounds.length ? `镜头背景变体（shots[i].bg）：${th.backgrounds.join('、')}` : '',
        th.music?.style ? `配乐建议：add_music_bed style=${th.music.style}${th.music.bpm ? ` bpm≈${th.music.bpm}` : ''}` : '',
        th.sfxStyle ? `音效风格：${th.sfxStyle}` : ''
      ]
      return { ok: true, topic: 'studio', name: th.name, content: content.filter(Boolean).join('\n') }
    }
    return { ok: false, message: `没有组件 / 主题「${key}」。组件：${cat.components.map((c) => c.type).join('、')}；主题：${cat.themes.map((t) => t.name).join('、')}` }
  }
  const q = (query ?? '').trim()
  const comps = q ? cat.components.filter((c) => `${c.type} ${c.title} ${c.desc} ${c.aliases.join(' ')}`.includes(q)) : cat.components
  const lines = [
    STUDIO_HOWTO,
    '## 主题（theme）',
    ...cat.themes.map((t) => `- ${t.name}（${t.title}）：${t.desc}`),
    '## 版式（layout）',
    ...cat.layouts.map((l) => `- ${l.name}（${l.title}）：${l.desc}`),
    `## 组件（items[].type）${q ? `（按「${q}」筛选）` : ''} —— 参数详情：mg_reference topic=studio name=组件名`,
    ...comps.map((c) => `- ${c.type}（${c.title}）：${c.desc}　参数：${Object.keys(c.props).join('、') || '无'}`),
    '## 转场（shots[i].transition，写在后一个镜头上）',
    cat.transitions.map((t) => `${t.name}（${t.title}）`).join('、'),
    '## 镜头运动（shots[i].camera）',
    cat.cameras.map((c) => `${c.name}（${c.title}）`).join('、'),
    '## 入场 / 出场预设（items[].enter / exit，一般不用写）',
    cat.enters.map((e) => e.name).join('、'),
    cat.exits.map((e) => e.name).join('、')
  ]
  return { ok: true, topic: 'studio', content: lines.join('\n') }
}
