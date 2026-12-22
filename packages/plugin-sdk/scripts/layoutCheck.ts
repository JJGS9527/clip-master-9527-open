/**
 * kb-plugin validate 用的版式描述校验（单独打成 dist/kb-plugin-layouts.mjs，命令行要用时才加载）。
 *
 * 直接用软件里的校验（preview-engine 的 parseMotionDoc / lintMotionDoc / parseEffectDoc），
 * 开发者打包前看到的报错和软件装载插件时插件管理器里显示的完全一样。
 * 这份校验连着软件的动效库一起打包（约 11 MB），所以不放进 kb-plugin.mjs 主文件。
 */
import { lintMotionDoc, parseMotionDoc } from '../../preview-engine/src/motionDoc'
import { parseEffectDoc } from '../../preview-engine/src/effectDoc'
import { MOTION_REFERENCE_TOPICS, motionReference } from '../../preview-engine/src/motionDocReference'
import { MOTION_DOC_GUIDE } from '../../../apps/desktop/src/shared/motionDesign'

/**
 * 版式描述参考手册（docs/layout-reference.md，scripts/build.mjs 生成）：
 * 正文就是软件里动效设计 AI 用的那份 MotionDoc 写法 + 各主题的预设清单，和渲染器同步，不会脱节。
 */
export function layoutReference(): string {
  const head = [
    '# 版式描述参考（MotionDoc）',
    '',
    '> 这份文件由 `node scripts/build.mjs` 从软件源码生成，不要手改。',
    '> 正文是软件里「动效设计」AI 用的同一份写法说明；里面提到的 motion_reference、save_motion 之类是软件内置 AI 的工具，',
    '> 插件开发者照着写 JSON 就行，预设清单都附在后面。',
    '',
    '插件里怎么用：',
    '',
    '- 文件放在 `contributes.content.docs` 指向的目录里（每份一个 `*.json`），`kind` 写 `motion`（动效库）或 `sticker`（贴纸库）。',
    '- 软件里的 id 是 `p<插件短码>-<文档 id>`：命令里用 `kb.docs.id("文档 id")` 拿到，交给 `add_motion` 的 motionId / `add_sticker` 的 stickerId。',
    '- `kb-plugin validate` 用软件同一套校验检查每份文档：写错的属性、没声明的参数绑定会报错；字太小、字压视频没描边、整份没动画这类会给提醒。',
    '- 渲染器只按 JSON 画，不执行任何代码：这里没有的图形和属性就是做不到的。',
    '- 用户在属性面板里能调的只有 `params` 里声明的参数：每个会变的东西（文案、颜色、位置、大小、开关）都开成参数，并且真的绑到图层上。',
    ''
  ].join('\n')
  const topics = MOTION_REFERENCE_TOPICS.map((topic) => `\n\n---\n\n## 参考：${topic}\n\n${motionReference(topic)}`).join('')
  return `${head}\n${MOTION_DOC_GUIDE}${topics}\n`
}

export type LayoutCheck = {
  /** motion / sticker = MotionDoc（动效 / 贴纸）；effect = EffectDoc（分屏、排版、文字、花字） */
  category: 'motion' | 'sticker' | 'effect'
  errors: string[]
  /** 能装，但效果会打折（字压视频没描边、整份没动画…） */
  warnings: string[]
  /** 自动修正了的写法（别家的 ease 名、图层别名…） */
  fixes: string[]
}

function categoryOf(kind: unknown): LayoutCheck['category'] {
  if (kind === 'sticker') return 'sticker'
  if (kind === 'motion' || kind === undefined || kind === null || kind === '') return 'motion'
  return 'effect'
}

export function checkLayoutDoc(doc: Record<string, unknown>): LayoutCheck {
  const category = categoryOf(doc.kind)
  if (category === 'effect') {
    const parsed = parseEffectDoc(doc)
    return { category, errors: parsed.ok ? [] : [parsed.message, ...(parsed.issues ?? [])], warnings: [], fixes: [] }
  }
  const parsed = parseMotionDoc(doc)
  if (!parsed.ok) return { category, errors: [parsed.message, ...parsed.issues], warnings: [], fixes: [] }
  // 动效的外层通用控制（同 renderer/src/lib/plugins.ts 的 RESERVED_MOTION_PARAMS）：贴纸没有外层控制，不查
  const reserved =
    category === 'motion'
      ? parsed.doc.params
        .map((param) => param.key)
        .filter((key) => RESERVED_MOTION_PARAMS.includes(key))
        .map((key) => `params 里的「${key}」是动效的外层通用控制（x / y 是位移、scale 缩放…），软件已经给了，换个名字（例如 cardY、cardSize）`)
      : []
  return { category, errors: reserved, warnings: lintMotionDoc(parsed.doc), fixes: parsed.fixes ?? [] }
}

/** 动效（kind=motion）的外层通用控制：x / y 是相对画面中心的位移（默认 0），scale / rotate / intensity / speed 由软件施加，color 会把字染成一色 */
const RESERVED_MOTION_PARAMS = ['x', 'y', 'scale', 'rotate', 'intensity', 'speed', 'color']
