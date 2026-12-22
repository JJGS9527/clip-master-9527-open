/** 读书展示 风格1：科普图卡、三物变形、一行字过渡页的参数表（画法在 fxE12Pages.ts） */
import { effectFontOptions } from './effectFonts'
import { P } from './motionLib/kit'
import type { MotionParamCond, MotionParamDef } from './motionParams'
import { E12_INK, E12_ORANGE } from './fxE12Kit'
import { transParams } from './fxE12Trans'

const img = (key: string, label: string, when?: MotionParamCond[]): MotionParamDef => ({ ...P.image(key, label), material: false, ...(when ? { when } : {}) })
const on = (when: MotionParamCond[], list: MotionParamDef[]): MotionParamDef[] => list.map((p) => ({ ...p, when: [...(p.when ?? []), ...when] }))

const headingParams = (def: string): MotionParamDef[] => [
  P.text('heading', '页眉标题（空着不画）', def),
  ...on([{ key: 'heading', not: [''] }], [
    P.text('kicker', '页眉上方小字（空着不画）', ''),
    P.pick('headFont', '页眉字体', 'serif', effectFontOptions()),
    P.num('headSize', '页眉字号（短边）', 0.07, 0.03, 0.16, 0.002),
    P.color('headColor', '页眉颜色', E12_INK),
    P.num('headX', '页眉横向位置（画宽）', 0.07, 0.02, 0.95, 0.01),
    P.num('headY', '页眉顶边位置（画高）', 0.07, 0, 0.6, 0.01),
    P.pick('headAlign', '页眉对齐', 'left', [['left', '左对齐'], ['center', '居中'], ['right', '右对齐']]),
    P.pick('headEnter', '页眉出场', 'pop', [['pop', '逐字弹出'], ['drop', '逐字落下'], ['type', '逐字打出'], ['fade', '逐字淡入']]),
  ]),
  { ...P.color('kickerColor', '页眉小字颜色', E12_ORANGE), when: [{ key: 'heading', not: [''] }, { key: 'kicker', not: [''] }] },
]

const presenterParams: MotionParamDef[] = [
  P.flag('presenter', '画一个讲解的角色', true),
  ...on([{ key: 'presenter', is: [true] }], [
    img('who', '讲解角色图（面朝右；空着画程序小人）'),
    P.num('whoX', '讲解角色横向位置（画宽）', 0.12, -0.1, 1.1, 0.01),
    P.num('whoY', '讲解角色脚底位置（画高）', 0.9, 0.3, 1.1, 0.01),
    P.num('whoH', '讲解角色身高（画高）', 0.36, 0.1, 0.9, 0.01),
    P.flag('whoFlip', '讲解角色水平翻转', false),
    P.num('whoBob', '讲解角色说话时的点头幅度（占身高）', 0.02, 0, 0.1, 0.002),
    P.pick('whoIdle', '讲解角色站着时的小动作', 'hop', [['none', '不动'], ['hop', '原地小跳'], ['breath', '呼吸起伏'], ['sway', '左右摇']]),
    P.num('whoAt', '讲解角色出现时刻', 0.2, 0, 6, 0.05, '秒', 'anim'),
  ]),
]

export const CARD_PARAMS: MotionParamDef[] = [
  img('img', '科普图（透明背景；空着画程序稻穗）'),
  P.num('imgX', '科普图中心横向位置（画宽）', 0.55, 0.1, 0.9, 0.01),
  P.num('imgY', '科普图中心纵向位置（画高）', 0.52, 0.15, 0.85, 0.01),
  P.num('imgW', '科普图宽度（画宽）', 0.6, 0.2, 1, 0.01),
  P.num('imgMaxH', '科普图最大高度（画高）', 0.66, 0.2, 1, 0.01),
  P.pick('imgEnter', '科普图出场', 'pop', [['pop', '伸缩弹出'], ['grow', '从底下长出'], ['slide', '从右边滑进'], ['fade', '淡入']]),
  P.num('imgAt', '科普图出现时刻', 0.15, 0, 6, 0.05, '秒', 'anim'),
  P.num('imgDur', '科普图出场用时', 0.6, 0.15, 2, 0.05, '秒', 'anim'),
  P.num('breath', '科普图停着时的呼吸幅度', 0.01, 0, 0.05, 0.001),
  P.num('push', '整页慢慢推近的幅度（0 不推）', 0.05, 0, 0.3, 0.01),
  P.num('squash', '弹出时的伸缩强度', 0.14, 0, 0.4, 0.01),
  P.text('labels', '标注（| 分隔；文字@x,y 放在图上 x,y（0–1），文字@x,y>px,py 再拉引线指到 px,py）', '种子|发芽|秧苗|分蘖|抽穗|成熟'),
  ...on([{ key: 'labels', not: [''] }], [
    P.pick('labelStyle', '标注样式', 'pill', [['pill', '胶囊牌'], ['plain', '只有字'], ['tag', '带圆点的小旗']]),
    P.pick('labelFont', '标注字体', 'kuaile', effectFontOptions()),
    P.num('labelSize', '标注字号（短边）', 0.036, 0.015, 0.09, 0.001),
    P.color('labelColor', '标注字色', E12_INK),
    P.color('labelFill', '标注底色', '#FFFDF6'),
    P.num('labelStart', '第一个标注出现时刻', 0.9, 0, 8, 0.05, '秒', 'anim'),
    P.num('labelGap', '标注之间的间隔', 0.45, 0, 3, 0.05, '秒', 'anim'),
    P.num('labelRow', '没写位置时标注排在图下方多远（图高）', 0.06, -0.6, 0.4, 0.01),
    P.num('labelBob', '标注停着时上下浮动的幅度（占字号）', 0.1, 0, 0.5, 0.01),
  ]),
  P.text('badge', '大号数字或结论（空着不画，例如 +20%）', ''),
  ...on([{ key: 'badge', not: [''] }], [
    P.text('badgeNote', '大号数字下面的小字', ''),
    P.color('badgeColor', '大号数字颜色', E12_ORANGE),
    P.pick('badgeFont', '大号数字字体', 'serif', effectFontOptions()),
    P.num('badgeSize', '大号数字字号（短边）', 0.12, 0.04, 0.3, 0.005),
    P.num('badgeX', '大号数字横向位置（画宽）', 0.84, 0.05, 0.95, 0.01),
    P.num('badgeY', '大号数字纵向位置（画高）', 0.3, 0.05, 0.95, 0.01),
    P.num('badgeAt', '大号数字出现时刻', 1.6, 0, 10, 0.05, '秒', 'anim'),
    P.num('badgeTilt', '大号数字倾斜角度', -6, -25, 25, 1, '°'),
    P.num('badgeWiggle', '大号数字停着时摇的角度', 3, 0, 15, 0.5, '°'),
  ]),
  ...headingParams('水稻的一生'),
  ...presenterParams,
  P.flag('dots', '纸面画浅色网点', true),
  { ...P.color('dotColor', '网点颜色', '#E4DCC6'), when: [{ key: 'dots', is: [true] }] },
  P.color('ink', '程序画法的描边色', E12_INK),
  ...transParams('cut', 'cut'),
]

export const MORPH_PARAMS: MotionParamDef[] = [
  P.num('count', '变几样（2 或 3）', 3, 2, 3, 1),
  img('i1', '第 1 样图（空着画程序谷粒）'),
  img('i2', '第 2 样图'),
  { ...img('i3', '第 3 样图'), when: [{ key: 'count', is: [3] }] },
  P.text('l1', '第 1 样名字', '稻谷'),
  P.text('l2', '第 2 样名字', '糙米'),
  { ...P.text('l3', '第 3 样名字', '白米'), when: [{ key: 'count', is: [3] }] },
  P.text('n1', '第 1 → 2 步说明（空着不画）', '剥掉外壳'),
  { ...P.text('n2', '第 2 → 3 步说明（空着不画）', '碾掉米糠'), when: [{ key: 'count', is: [3] }] },
  P.pick('layout', '排法', 'row', [['row', '横着一字排开、依次出现'], ['column', '竖着从上往下排（竖屏用）'], ['stack', '同一个位置变身']]),
  P.num('size', '每样的高度（画高）', 0.34, 0.1, 0.7, 0.01),
  { ...P.num('y', '主体中心纵向位置（画高）', 0.5, 0.2, 0.8, 0.01), when: [{ key: 'layout', not: ['column'] }] },
  { ...P.num('spread', '排开的总长（横排占画宽 / 竖排占画高）', 0.72, 0.3, 0.95, 0.01), when: [{ key: 'layout', not: ['stack'] }] },
  P.num('first', '第 1 样出现时刻', 0.3, 0, 6, 0.05, '秒', 'anim'),
  P.num('step', '每一步间隔', 1.6, 0.3, 6, 0.05, '秒', 'anim'),
  P.num('squash', '变身时的伸缩强度', 0.2, 0, 0.5, 0.01),
  P.num('spin', '变身时转一下的角度', 12, 0, 60, 1, '°'),
  P.num('idle', '每样出来后轻轻摇的角度', 4, 0, 20, 0.5, '°'),
  P.num('pops', '每样出来时冒的冲击线条数（0 不画）', 5, 0, 9, 1),
  P.color('arrow', '箭头和步骤说明颜色', E12_ORANGE),
  { ...P.flag('arrows', '画箭头', true), when: [{ key: 'layout', not: ['stack'] }] },
  P.pick('labelFont', '名字字体', 'serif', effectFontOptions()),
  P.num('labelSize', '名字字号（短边）', 0.05, 0.02, 0.12, 0.002),
  P.color('labelColor', '名字颜色', E12_INK),
  P.num('noteSize', '步骤说明字号（短边）', 0.032, 0.015, 0.08, 0.001),
  ...headingParams(''),
  P.flag('dots', '纸面画浅色网点', true),
  { ...P.color('dotColor', '网点颜色', '#E4DCC6'), when: [{ key: 'dots', is: [true] }] },
  P.color('ink', '程序画法的描边色', E12_INK),
  ...transParams('cut', 'cut'),
]

export const LINE_PARAMS: MotionParamDef[] = [
  P.text('text', '这一行字（| 分行）', '春天，从一粒种子开始。'),
  P.pick('font', '字体', 'serif', effectFontOptions()),
  P.num('size', '字号（短边）', 0.06, 0.025, 0.16, 0.002),
  P.color('color', '字色', E12_INK),
  P.num('textX', '横向位置（画宽）', 0.5, 0.05, 0.95, 0.01),
  P.num('textY', '顶边纵向位置（画高）', 0.46, 0.05, 0.9, 0.01),
  P.pick('align', '对齐', 'center', [['center', '居中'], ['left', '左对齐'], ['right', '右对齐']]),
  P.pick('enter', '出字方式', 'type', [['type', '逐字打出'], ['pop', '逐字弹出'], ['drop', '逐字落下'], ['fade', '逐字淡入']]),
  P.num('at', '第一个字出现时刻', 0.35, 0, 6, 0.05, '秒', 'anim'),
  P.num('cps', '每秒出几个字', 9, 1, 40, 0.5, '字/秒', 'anim'),
  P.flag('underline', '字下面画一道手绘线', true),
  { ...P.color('lineColor', '手绘线颜色', E12_ORANGE), when: [{ key: 'underline', is: [true] }] },
  P.flag('deco', '画一个小装饰（米粒 / 道具图）', true),
  ...on([{ key: 'deco', is: [true] }], [
    img('decoImg', '小装饰图（空着画程序米粒）'),
    P.num('decoX', '小装饰横向位置（画宽）', 0.5, 0.05, 0.95, 0.01),
    P.num('decoY', '小装饰底边位置（画高）', 0.4, 0.05, 0.95, 0.01),
    P.num('decoH', '小装饰高度（画高）', 0.14, 0.04, 0.5, 0.01),
    P.num('decoBob', '小装饰上下跳的幅度（占高度）', 0.08, 0, 0.4, 0.01),
    P.num('decoAt', '小装饰出现时刻', 0.1, 0, 6, 0.05, '秒', 'anim'),
  ]),
  P.flag('dots', '纸面画浅色网点', false),
  { ...P.color('dotColor', '网点颜色', '#E4DCC6'), when: [{ key: 'dots', is: [true] }] },
  P.color('ink', '程序画法的描边色', E12_INK),
  ...transParams('cut', 'cut'),
]
