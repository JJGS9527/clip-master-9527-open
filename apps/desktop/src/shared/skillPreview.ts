/**
 * 技能效果预览：对话窗口「技能 → 效果预览」页里内置技能的小样片，点开后是这个技能每种风格各一段。
 *
 * 公开发行版可读同名 .mp4 和 .webp，旧 .webm 和 .jpg 继续可用。
 * 文件随安装包带（`素材\技能预览\`）：
 * - `<技能 slug>.webm` + 同名 `.jpg` 海报：卡片上那一段（技能总览）；
 * - `<技能 slug>--<风格 id>.webm` + 同名 `.jpg`：每种风格一段；
 * - `styles.json`：每个技能的风格清单（id、中文名、一句话说明，按它排顺序）。
 * 由 `scripts/build-skill-previews.mjs` 用 MG 渲染进程 + FFmpeg 生成（VP9，横版或竖版）。
 * 找目录的顺序见 main/skillPreview.ts。
 */
export type SkillPreviewStyle = {
  /** 风格 id（文件名 `<slug>--<id>` 里那段） */
  id: string
  /** 中文名；清单里没写就是 id */
  name: string
  /** 一句话说明，没有就不给 */
  desc?: string
  /**
   * 告诉 AI 用哪种风格时附上的参数（工具认的值，如 `fisheye`、`look: inkDoc`）；
   * 没有对应参数的风格（样片示意自己起的名字）不给，「用这个风格」时改附一句说明
   */
  hint?: string
  /** 分组（一个技能有好几层选项时：题材模板 / 装饰风格 / 版式…），没有就不分组 */
  group?: string
  /** 按原生竖屏比例展示，旧清单默认为横屏。 */
  portrait?: boolean
  /**
   * 样片（webm 绝对路径）。没有 = 这种风格还没做样片：预览窗口里显示占位框，不隐藏
   * （styles.json 里写了但目录里没有文件的风格、技能配方里有但清单里没写的 styleN 都算）
   */
  video?: string
  poster?: string
  bytes?: number
  /** styles.json 里标了 pending：风格还在开发，样片等做完再补（占位框上写「开发中」） */
  pending?: boolean
}

export type SkillPreviewItem = {
  /** 技能 slug（文件名） */
  slug: string
  /** 卡片上放的那段视频（webm 绝对路径）：总览那段；没有总览就是第一种有样片的风格；一段都没有就不给（卡片上显示占位） */
  video?: string
  /** 海报（第一眼看到的那一帧），没有就不给 */
  poster?: string
  bytes?: number
  /** 每种风格一段（按 styles.json 的顺序，没样片的也在里面）；这个技能没分风格就是空的 */
  styles: SkillPreviewStyle[]
}

export type SkillPreviewList = {
  /** 用的是哪个目录；一个都没找到 = null */
  dir: string | null
  items: SkillPreviewItem[]
  /** 目录里的「素材说明.txt」（样片用到的第三方素材出处），没有就不给 */
  credits?: string
  /** 找过的目录（找不到时给用户看） */
  looked: string[]
}
