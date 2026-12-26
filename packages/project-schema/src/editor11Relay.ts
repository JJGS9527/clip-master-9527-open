/** 格子决定哪一路视频可见。以左上角为起点，逐行记录某一格换成下一景的第一帧。 */
const ribbon = [
   85,  81,  81,  77,  73,  69,  69,  65,  61,
   33,  37,  41,  41,  45,  49,  53,  53,  57,
   29,  25,  25,  21,  17,  21,  25,  25,  29,
   57,  53,  49,  49,  45,  41,  37,  37,  33,
   61,  65,  65,  69,  73,  77,  77,  81,  85
]
const diagonal = [
  105, 101, 101,  97,  93,  89,  89,  85,  81,
  109, 105, 101, 101,  97,  93,  89,  89,  85,
  113, 109, 109, 105, 101,  97,  97,  93,  89,
  117, 113, 109, 109, 105, 101,  97,  97,  93,
  121, 117, 117, 113, 109, 105, 105, 101,  97
]
// 两次追景都在末格提前一帧收齐。中段的格窗从正中心向右走，不对称。
const chase = diagonal.map(f => Math.min(132, f + 12))
const spiral = [
  226, 181, 178, 178, 175, 172, 169, 169, 223,
  229, 190, 184, 142, 139, 139, 160, 166, 220,
  229, 193, 187, 145, 132, 136, 157, 163, 220,
  232, 196, 190, 148, 148, 151, 154, 160, 217,
  235, 199, 199, 202, 205, 208, 211, 211, 214
]
const corners = [
  240, 244, 244, 248, 251, 254, 254, 257, 260,
  244, 248, 251, 251, 254, 257, 260, 260, 263,
  248, 251, 251, 254, 257, 260, 260, 263, 266,
  244, 248, 251, 251, 254, 257, 260, 260, 263,
  240, 244, 244, 248, 251, 254, 254, 257, 260
]
const rise = [
  293, 289, 289, 285, 281, 285, 289, 289, 293,
  289, 285, 285, 281, 277, 281, 285, 285, 289,
  285, 281, 281, 277, 273, 277, 281, 281, 285,
  281, 277, 277, 273, 270, 273, 277, 277, 281,
  277, 273, 273, 270, 266, 270, 273, 273, 277
]

export const RELAY_MAPS = [
  ribbon, diagonal, chase, spiral, corners, rise,
  diagonal.map(f => f + 214), chase.map(f => f + 214)
]
export const RELAY_EDGES = [0, ...RELAY_MAPS.map(g => Math.max(...g)), 378]
export const RELAY_PHASES = [
  '首景展开', '对角追入', '第一道斜带收尾', '绕中心展开', '左角合流',
  '自下而上', '回景追入', '第二道斜带收尾', '首景留尾'
]

/** 同段所有机位、遮罩与声音共用一把帧尺。半开区间使 F132、F266 同帧接力。 */
export function relayFrame(phase: number, ref: number, length: number): number {
  const start = RELAY_EDGES[phase]
  return Math.round((ref - start) * length / (RELAY_EDGES[phase + 1] - start))
}

/** 返回格位相对于当前主镜头的通道号。追景在前一轮收完之前已经入画。 */
export function relayCells(phase: number, local: number, length: number): number[] {
  const front = RELAY_MAPS[phase], tail = RELAY_MAPS[phase + 1]
  return Array.from({ length: 45 }, (_, i) => {
    if (!front) return 0
    if (tail && local >= relayFrame(phase, tail[i], length)) return 2
    return local >= relayFrame(phase, front[i], length) ? 1 : 0
  })
}
