/** 独立视频效果的绘制参数。 */
export const E11_MASKS = [
  { mode: "counter", name: "昼夜对切", actions: ["中线分景", "上下反打", "斜角交汇"], matte: false, ink: "#ffdf94" },
  { mode: "keys", name: "琴键切街", actions: ["错落琴键", "横向折页", "两端合奏"], matte: false, ink: "#c6ff76" },
  { mode: "pearl", name: "海风圆镜", actions: ["飞沫", "圆镜", "涟漪"], matte: false, ink: "#97f4ff" },
  { mode: "arrival", name: "擦肩先到", actions: ["左侧掠入", "弧线展开", "斜向回切"], matte: true, ink: "#ffe1b0" },
  { mode: "stationpass", name: "报站穿行", actions: ["双开门", "侧拉门", "过站横带"], matte: true, ink: "#fbe4a5" },
  { mode: "folio", name: "快门散页", actions: ["扇形散页", "横排印样", "叠印放大"], matte: false, ink: "#ffedc9" },
  { mode: "fixed", name: "背影换季", actions: ["从地平线升起", "斜线换景", "左右会合"], matte: true, ink: "#ffe0a6" },
  { mode: "echoes", name: "步影回声", actions: ["向左拖尾", "左右分身", "向右追上"], matte: true, ink: "#ffcd82" },
  { mode: "inside", name: "剪影放映", actions: ["整幅投映", "由下而上", "光带穿行"], matte: true, ink: "#e4d6ff" },
  { mode: "meridian", name: "同景时差", actions: ["竖窗交替", "斜切日影", "中轴扩散"], matte: false, ink: "#ffda96" },
] as const
export type E11Mask = typeof E11_MASKS[number]
export type MaskMode = E11Mask['mode']
