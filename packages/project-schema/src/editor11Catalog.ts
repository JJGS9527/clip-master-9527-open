/** 独立视频效果的绘制参数。 */
export const E11_STYLES = [
  { mode: "glyph", component: "视频填字与满幅揭示", copy: "过 山 车｜游园手记", color: "#f4d6a5", enter: 1.85, hold: 0.42, needs: "main" },
  { mode: "shutter", component: "圆头竖条交错开合", copy: "暮 色 放 映｜沿海一晚", color: "#ffcc87", enter: 1.65, hold: 0.58, needs: "alt" },
  { mode: "mosaic", component: "离散方格逐点聚合", copy: "", color: "#d1ecf3", enter: 2.65, hold: 0.65, needs: "alt" },
  { mode: "orbit", component: "错落圆窗与中轴并帧", copy: "", color: "#ffe0a1", enter: 2.15, hold: 0.75, needs: "alt" },
  { mode: "contact", component: "白底印样与单格撑满", copy: "同 一 张 桌｜冬日聚会", color: "#d05438", enter: 1.45, hold: 0.72, needs: "alt" },
  { mode: "diagonal", component: "交叉斜条与中央洗印", copy: "海 岸 回 放｜傍晚手持", color: "#fff0d7", enter: 0.56, hold: 0.75, needs: "alt" },
  { mode: "screen", component: "设备屏幕内嵌与穿屏", copy: "", color: "#ead2a7", enter: 1.25, hold: 0.62, needs: "alt" },
  { mode: "mirror", component: "镜框内换景再转满幅", copy: "", color: "#d5e3ca", enter: 0.95, hold: 0.72, needs: "alt" },
  { mode: "anchor", component: "透明前景跨镜钉位", copy: "", color: "#dadaae", enter: 0.36, hold: 1.1, needs: "matte" },
  { mode: "fill", component: "人物轮廓作差集蒙版", copy: "", color: "#f6c680", enter: 0.37, hold: 1.12, needs: "both" },
  { mode: "behind", component: "大字被真人遮挡", copy: "冬 日 城 市｜步行记录", color: "#ffb449", enter: 0.56, hold: 1.48, needs: "matte" },
  { mode: "cutcard", component: "描边主体与剪贴入画", copy: "街 角 的 光", color: "#fff3e3", enter: 0.48, hold: 0.84, needs: "matte" },
  { mode: "clone", component: "同主体逐拍复制和撤回", copy: "", color: "#ffe9ca", enter: 1.8, hold: 0.82, needs: "matte" },
  { mode: "grade", component: "保主体的局部色带", copy: "", color: "#f4af66", enter: 1.44, hold: 0.82, needs: "main" },
  { mode: "ribbon", component: "压高图带与固定双端字", copy: "海 岬｜太 平 洋", color: "#f8e5cc", enter: 1.32, hold: 0.86, needs: "main" },
  { mode: "count", component: "倒数和独立地点章牌", copy: "三 处 海 岸｜冬季路线", color: "#d6e6ee", enter: 1.78, hold: 0.84, needs: "main" },
  { mode: "station", component: "红色地点字与测绘线", copy: "下 一 站｜海港以东", color: "#e0332a", enter: 0.72, hold: 1.12, needs: "alt" },
  { mode: "memory", component: "闪现照片与回到原镜", copy: "", color: "#ccd7d1", enter: 0.78, hold: 1.06, needs: "alt" },
  { mode: "match", component: "横掠遮挡与同位物件", copy: "", color: "#d9b77c", enter: 0.43, hold: 0.97, needs: "alt" },
  { mode: "pulse", component: "同位微闪与深色交替", copy: "", color: "#f4c07e", enter: 0.58, hold: 1.05, needs: "alt" },
] as const
export type E11Style = typeof E11_STYLES[number]
export type E11Needs = E11Style['needs']
export const e11Effect = (mode: E11Style['mode'] | import('./editor11Trailers').E11Trailer['mode'] | import('./editor11Masks').MaskMode | import('./editor11Scores').ScoreMode | 'relay'): string => 'fx-e11-' + mode

/** 用户自定义遮罩顶点，按画布大小归一化。 */
export function e11Points(value: string): [number, number][] {
  const items = value.trim().split('|')
  if (items.length < 4 || items.length > 12) return []
  const pairs = items.map(item => item.split(',').map(x => x.trim() ? Number(x) : NaN))
  if (pairs.some(pair => pair.length !== 2 || pair.some(x => !Number.isFinite(x) || x < 0 || x > 1))) return []
  const area = pairs.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = pairs[(i + 1) % pairs.length]
    return sum + x * nextY - nextX * y
  }, 0)
  if (Math.abs(area) < .002) return []
  return pairs.map(([x, y]) => [x, y])
}
