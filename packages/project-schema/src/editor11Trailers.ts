/** 工具、预览卡和效果面板共用稳定编号。 */
export const E11_TRAILERS = [
  {
    number: 22, mode: 'postcard', name: '晴日开窗', component: '字孔与三扇窗',
    text: '出发|DAY TRIP', refs: [2, 12],
    picture: '先在纸面的大字里看见街景，第二次快门分三扇打开，红色刊头落到实景上。',
    edit: '第一镜选纹理丰富的运动中景。字孔打开后接三至四个短细节，再按左、中、右给三路同色系镜头。末段让远景多走两拍。text 写刊头|小字。'
  },
  {
    number: 23, mode: 'foley', name: '动作响板', component: '撞点推拉',
    text: '', refs: [4, 5],
    picture: '环境长镜起手，物件触碰时短推，连续换角度后留出回响。',
    edit: '先环境、再手和物件、最后给动作结果。把 inSec 放在接触前，sfx.tap 依序给杯碟、金属、开关等真实动作声，hitSec 标出声音触点。短推只跟触点，连击间保留干净画面。'
  },
  {
    number: 24, mode: 'emulsion', name: '暗房冲刺', component: '斜切负片',
    text: '', refs: [7, 8],
    picture: '镜长逐级压短，负片窄带切过高光，重拍落下时展开成整拍大景。',
    edit: '明暗相近的同向运动先行，海岸、公路、飞行都适合。渐强音效尾端对齐放宽的第一刀，给它开阔的远景。负片只扫过局部，避免整屏反相。'
  },
  {
    number: 25, mode: 'keepsake', name: '记忆连拍', component: '圆窗印片',
    text: '', refs: [6, 11],
    picture: '按键声触发等时记忆连拍，圆窗展开后留给人物一整个动作。',
    edit: '一镜触发，接连续短片，每组回到相近构图的动作。优先给足不同素材。按键、渐强、回落分轨。圆窗后的镜头要够长，不用停帧顶时间。'
  },
  {
    number: 26, mode: 'nightbus', name: '夜车掠影', component: '车窗拖影与街标',
    text: 'LAST|NIGHT|TRAIN', refs: [9, 13],
    picture: '三枚小字横向锁位，半拍灯影接错拍行人，车窗横扫到下一个街区。',
    edit: '按路灯、倒影、站台、行人、车流交替远近，运动方向相近。开场保持三段短字的位置，过车声跨越下一镜。text 写左|中|右。'
  },
  {
    number: 27, mode: 'projector', name: '午夜放映', component: '走片三联画',
    text: '夜场|AFTER HOURS', refs: [10, 14],
    picture: '放映机声中三联画亮起，碎镜逐次放慢，片门纵向走片、暖光漏入后接长镜。',
    edit: '前三路给有纵深的不同景别，先碎后长。挑窗影和背影作慢段，用片门上下滚动接一条长动作。text 写主标题|副行。'
  },
  {
    number: 28, mode: 'downword', name: '一拍一词', component: '留白落字',
    text: '把|今天|留在|这座|城市', refs: [1, 3, 15],
    picture: '五个鼓点各落一词，左右上下依次让开主体，歌声进入后退字看路。',
    edit: '开头五镜分别留右、左、上、下、中间的空间。text 用 | 切成 2–8 组短词。主句结束后从整拍进入双拍，优先接能延续视线的运动镜头。'
  }
] as const
export type E11Trailer = typeof E11_TRAILERS[number]
