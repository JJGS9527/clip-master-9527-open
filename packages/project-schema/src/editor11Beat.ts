export const E11_BEAT_STYLE = { number: 21, mode: 'beat-grid', name: '螺旋骨牌快切', component: '卡点双层变换' } as const
export const E11_BEAT_EFFECT = 'fx-e11-beat-grid'
export const E11_BEAT_DIR = '风格21-螺旋骨牌快切'

// IDs double as the saved effect parameter and the ordered-shot tool input.
export const E11_BEAT_VARIANTS = [
  ['spiral-domino', '中心螺旋骨牌', '从中心相邻格顺时针传递，格子绕边缘折向下一层，随后融成新镜头'],
  ['ring-tiles', '方环拼入', '整圈方格从内向外弹入，逐环扩大取景'],
  ['brick-zip', '砖缝错位拉链', '错半格的砖块逐排反向侧滑'],
  ['checker-lock', '棋盘两段扣合', '黑白棋格分成两批，从格心向四边铺展'],
  ['pinwheel', '四角风车格', '按四区和半径展开，格内画面绕自己的中心摆正'],
  ['pixel-cloud', '碎片聚合', '固定伪随机次序散落缩放，形成不规则密集接管'],
  ['diagonal-zip', '斜线拉链', '斜向波一条接一条扫过格网'],
  ['center-columns', '中轴列门', '先开中心两列，再向两边以折门方式打开'],
  ['rain-bars', '错速雨帘', '全高竖条分时从上下交错落入'],
  ['accordion', '手风琴折页', '横向长条以相反边缘为轴连续折叠'],
  ['quadrant-hinges', '四象限翻板', '依次翻转四块大画面，从水平轴与垂直轴交替合上'],
  ['edge-magnets', '四边磁吸', '外圈格从最近边缘移入，中心格最后就位'],
  ['triangles', '三角折晶', '每个单元分两片三角面，沿相反梯度亮起'],
  ['honeycomb', '蜂窝生长', '六角格从中心扩张，边上拼成完整画面'],
  ['diamonds', '菱面接管', '交错对角菱形从格心长成，向右上层层传递'],
  ['radial-shards', '放射玻璃片', '从一点切出大小不同的长碎片，碎片随夹角旋入'],
  ['fan-blades', '涡轮叶片', '多枚扇叶同时扫出下一层，叶片间隙逐步闭合'],
  ['diagonal-slats', '斜板抽片', '平行斜板沿自身法线快速拓宽'],
  ['strip-braid', '经纬交织', '一组竖带先起，横带穿过空隙补全'],
  ['twin-doors', '对开双门', '中心门缝向两边开，新画面始终原位'],
  ['four-panel', '四块向外退场', '旧画面分四块抽离，让下面的镜头显出来'],
  ['split-shear', '错阶双幅', '上、下大幅从两边同时拖入并严丝合缝'],
  ['expanding-rings', '同心圈层换景', '由内向外各圈先后亮起，暂时保留旧画面的环带'],
  ['shutter-iris', '八叶光圈', '圆心处的小型八边形光圈旋转放大，露出后景'],
  ['radial-clock', '时针扫圈', '指针沿圆心走完一周，逐角度完成切换'],
  ['lens-eye', '睁眼透景', '先显露横线，曲面沿中线向上下分开'],
  ['wave-front', '波纹横掠', '波谷波峰一起推过画幅，下一层完整跟进'],
  ['ripple', '双环水波', '第一圈先擦过画面，第二圈把残留旧画面收走'],
  ['ink-drops', '墨滴连片', '多个软边墨点扩张为连续遮罩，从内向外合并'],
  ['film-peel', '曲面翻页', '移动曲线下露出后景，折页附近保留窄阴影'],
  ['tunnel-zoom', '穿窗推镜', '新镜头从中心窗口扩张，取景由略放大回到满幅'],
  ['prism-streak', '棱镜错相', '前缘沿六层错位条带推进，窄带处发生方向交错的折光'],
] as const

export type E11BeatVariant = typeof E11_BEAT_VARIANTS[number][0]
