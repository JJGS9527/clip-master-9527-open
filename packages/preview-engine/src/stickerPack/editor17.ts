import { CASE_PROPS, evidenceObject } from '../caseObjects'
import { pack, pColor, pRange } from './kit'

/** 案件解读与贴纸动画的法律分类共用同一份矢量图。这里不依赖人物、文件或案件信息。 */
export const JOURNAL_STICKERS = CASE_PROPS.map(([id, name]) =>
  pack({
    id: 'pk-e17-case-' + id,
    name: '案件解读 · ' + name,
    cat: 'law',
    box: [320, 204],
    at: [0.68, 0.58],
    kw: '案件解读 法律案件解读 案情速写 法理透镜 争点双栏 ' + name,
    note: '可单独叠放的案件物件，调整纸色、墨线、重点与入场速度。',
    params: [
      pColor('signal', '重点颜色', '#AF3725'),
      pColor('paper', '物件底色', '#F8EDD8'),
      pColor('lineInk', '墨线颜色', '#202D3B'),
      pRange('weight', '线条粗细', 3.75, 1.5, 7, 0.25, 'look', 'px'),
      pRange('unfold', '展开时间', 0.34, 0.09, 1.05, 0.01, 'anim', '秒')
    ],
    draw: (s) => {
      const t = s.still ? 1 : Math.min(1, Math.max(0, s.t / s.num('unfold', 0.34)))
      const p = 1 - (1 - t) ** 3
      if (p <= 0) return
      s.c.save()
      try {
        const m = s.still ? 0 : Math.sin(s.t * 1.86) * 0.42
        const z = 0.86 + 0.14 * p
        s.c.rotate(-0.097 * (1 - p) + 0.03 * m)
        evidenceObject(
          s.c,
          id,
          0,
          0,
          z,
          p,
          m,
          s.col('paper', '#F8EDD8'),
          s.col('lineInk', '#202D3B'),
          s.col('signal', '#AF3725'),
          s.num('weight', 3.75),
          true
        )
      } finally {
        s.c.restore()
      }
    }
  })
)
