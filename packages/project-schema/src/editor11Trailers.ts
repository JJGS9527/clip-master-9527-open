/** 独立视频效果的绘制参数。 */
export const E11_TRAILERS = [
  { mode: "postcard", component: "字孔与三扇窗", text: "出发|DAY TRIP" },
  { mode: "foley", component: "撞点推拉", text: "" },
  { mode: "emulsion", component: "斜切负片", text: "" },
  { mode: "keepsake", component: "圆窗印片", text: "" },
  { mode: "nightbus", component: "车窗拖影与街标", text: "LAST|NIGHT|TRAIN" },
  { mode: "projector", component: "走片三联画", text: "夜场|AFTER HOURS" },
  { mode: "downword", component: "留白落字", text: "把|今天|留在|这座|城市" },
] as const
export type E11Trailer = typeof E11_TRAILERS[number]
