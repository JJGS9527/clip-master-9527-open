/** 读书展示 风格1「绘本长卷」的参数表（画法在 fxE12Scroll.ts） */
import { effectFontOptions } from './effectFonts'
import { P } from './motionLib/kit'
import type { MotionParamCond, MotionParamDef } from './motionParams'
import { E12_INK, E12_PAPER } from './fxE12Kit'
import { transParams } from './fxE12Trans'

const img = (key: string, label: string, when?: MotionParamCond[]): MotionParamDef => ({ ...P.image(key, label), material: false, ...(when ? { when } : {}) })
const w = (def: MotionParamDef, when: MotionParamCond[]): MotionParamDef => ({ ...def, when: [...(def.when ?? []), ...when] })

/** 第 n 个角色的默认站位：起点、终点、用时（秒）、延迟 */
export const ACTOR_DEFAULTS = [
  { x0: -0.12, x1: 0.42, delay: 0 },
  { x0: 0.06, x1: 0.6, delay: 0 },
  { x0: 0.22, x1: 0.76, delay: 0 },
]
export const PROP_DEFAULTS = [{ x: 0.72, y: 0.7 }, { x: 0.86, y: 0.42 }]

function actorParams(n: number): MotionParamDef[] {
  const k = (s: string): string => `a${n}${s}`
  const d = ACTOR_DEFAULTS[n - 1]
  const on: MotionParamCond[] = n === 1 ? [] : n === 2 ? [{ key: 'actors', not: [1] }] : [{ key: 'actors', is: [3] }]
  const section = `角色 ${n}`
  const walking: MotionParamCond[] = [...on, { key: k('walk'), not: [0] }]
  return [
    img(k(''), `角色 ${n} 图（走路 A 帧，面朝右；空着画程序小人）`, on.length ? on : undefined),
    img(k('b'), `角色 ${n} 走路 B 帧（空着只颠不换帧）`, walking),
    w(P.num(k('x0'), `角色 ${n} 起点横向位置（画宽）`, d.x0, -0.6, 1.4, 0.01), on),
    w(P.num(k('x1'), `角色 ${n} 终点横向位置（画宽；和起点一样 = 原地跑，背景在后面卷）`, d.x1, -0.6, 1.4, 0.01), on),
    w(P.num(k('delay'), `角色 ${n} 出场延迟`, d.delay, 0, 8, 0.05, '秒', 'anim'), on),
    w({ ...P.num(k('move'), `角色 ${n} 走到终点用时（0 = 走满整页）`, 1.8, 0, 4, 0.1, '秒', 'anim'), hardMax: 30 }, on),
    w(P.pick(k('after'), `角色 ${n} 到终点以后`, 'run', [['run', '原地接着跑（背景在后面卷）'], ['idle', '停下做小动作']]), [...on, { key: k('move'), not: [0] }]),
    w(P.num(k('h'), `角色 ${n} 身高（占背景显示高度）`, 0.3, 0.08, 0.9, 0.01), on),
    w(P.num(k('dy'), `角色 ${n} 脚底上下偏移（占背景显示高度）`, 0, -0.4, 0.2, 0.005), on),
    w(P.num(k('walk'), `角色 ${n} 步频（0 = 站着不动）`, 3.4, 0, 7, 0.1, '步/秒', 'anim'), on),
    w(P.num(k('bob'), `角色 ${n} 每一步蹦起的高度（占身高）`, 0.1, 0, 0.3, 0.005), walking),
    w(P.num(k('lean'), `角色 ${n} 跑动时身子前后摆的角度`, 4, 0, 15, 0.5, '°'), walking),
    { ...P.pick(k('idle'), `角色 ${n} 停下时的小动作`, 'breath', [['none', '不动'], ['breath', '呼吸起伏'], ['hop', '原地小跳'], ['sway', '左右摇']]), when: on, whenAny: [{ key: k('walk'), is: [0] }, { key: k('after'), is: ['idle'] }] },
    w(P.flag(k('flip'), `角色 ${n} 水平翻转（朝左走）`, false), on),
    w(P.pick(k('enter'), `角色 ${n} 出场方式`, 'appear', [['appear', '直接走进来'], ['pop', '弹出'], ['drop', '从上面落下']]), on),
  ].map((p) => ({ ...p, section }))
}

function propParams(n: number): MotionParamDef[] {
  const k = (s: string): string => `p${n}${s}`
  const d = PROP_DEFAULTS[n - 1]
  const on: MotionParamCond[] = n === 1 ? [{ key: 'props', not: [0] }] : [{ key: 'props', is: [2] }]
  const section = `道具 ${n}`
  return [
    img(k(''), `道具 ${n} 图（空着画程序米粒）`, on),
    w(P.num(k('x'), `道具 ${n} 横向位置（画宽）`, d.x, -0.2, 1.2, 0.01), on),
    w(P.num(k('y'), `道具 ${n} 底边纵向位置（画高）`, d.y, 0.05, 1.1, 0.01), on),
    w(P.num(k('h'), `道具 ${n} 高度（占背景显示高度）`, 0.22, 0.04, 0.9, 0.01), on),
    w(P.num(k('at'), `道具 ${n} 出现时刻`, 0.6 + n * 0.5, 0, 12, 0.05, '秒', 'anim'), on),
    w(P.pick(k('pop'), `道具 ${n} 出现方式`, 'pop', [['pop', '伸缩弹出'], ['drop', '落下弹跳'], ['grow', '从底下长出'], ['fade', '淡入']]), on),
    w(P.pick(k('idle'), `道具 ${n} 停着的小动作`, 'float', [['none', '不动'], ['float', '上下漂'], ['wobble', '左右摇'], ['breath', '一鼓一缩']]), on),
    w(P.num(k('amp'), `道具 ${n} 小动作幅度`, 0.04, 0.005, 0.2, 0.005), [...on, { key: k('idle'), not: ['none'] }]),
    w(P.flag(k('world'), `道具 ${n} 跟着背景卷动`, false), on),
    w(P.pick(k('link'), `道具 ${n} 跟着谁联动`, 'none', [['none', '不联动'], ['a1', '角色 1'], ['a2', '角色 2'], ['a3', '角色 3'], ...(n === 2 ? [['p1', '道具 1（跟着它一伸一缩）']] as Array<[string, string]> : [])]), on),
    w(P.pick(k('react'), `道具 ${n} 怎么联动`, 'bump', [['bump', '被经过 / 踩到时压扁、歪一下'], ['ride', '顶在角色头上跟着蹦']]), [...on, { key: k('link'), is: ['a1', 'a2', 'a3'] }]),
    w(P.num(k('force'), `道具 ${n} 联动力度`, 1, 0.2, 3, 0.05), [...on, { key: k('link'), not: ['none'] }]),
    w(P.num(k('rideX'), `道具 ${n} 顶在头上的前后偏移（角色宽）`, 0, -0.6, 0.6, 0.01), [...on, { key: k('link'), is: ['a1', 'a2', 'a3'] }, { key: k('react'), is: ['ride'] }]),
    w(P.num(k('rideY'), `道具 ${n} 顶在头上往下压多少（角色高）`, 0.08, -0.3, 0.5, 0.01), [...on, { key: k('link'), is: ['a1', 'a2', 'a3'] }, { key: k('react'), is: ['ride'] }]),
  ].map((p) => ({ ...p, section }))
}

function bubbleParams(n: number): MotionParamDef[] {
  const k = (s: string): string => `b${n}${s}`
  const on: MotionParamCond[] = n === 1 ? [{ key: 'bubbles', not: [0] }] : [{ key: 'bubbles', is: [2] }]
  const section = `拟声气泡 ${n}`
  return [
    w(P.text(k(''), `气泡 ${n} 文字`, n === 1 ? '嘿咻！' : '好啦！'), on),
    w(P.num(k('at'), `气泡 ${n} 出现时刻`, n === 1 ? 1.0 : 2.4, 0, 12, 0.05, '秒', 'anim'), on),
    w(P.num(k('dur'), `气泡 ${n} 停留时长`, 1.4, 0.3, 8, 0.05, '秒', 'anim'), on),
    w(P.pick(k('on'), `气泡 ${n} 挂在哪`, n === 1 ? 'a1' : 'a2', [['a1', '角色 1 头上'], ['a2', '角色 2 头上'], ['a3', '角色 3 头上'], ['p1', '道具 1 上方'], ['p2', '道具 2 上方'], ['free', '自定位置']]), on),
    w(P.num(k('x'), `气泡 ${n} 横向位置（画宽）`, 0.5, 0.05, 0.95, 0.01), [...on, { key: k('on'), is: ['free'] }]),
    w(P.num(k('y'), `气泡 ${n} 纵向位置（画高）`, 0.3, 0.05, 0.95, 0.01), [...on, { key: k('on'), is: ['free'] }]),
    w(P.pick(k('shape'), `气泡 ${n} 形状`, n === 1 ? 'round' : 'burst', [['round', '圆角'], ['burst', '爆炸'], ['cloud', '云朵']]), on),
  ].map((p) => ({ ...p, section }))
}

export const SCROLL_PARAMS: MotionParamDef[] = [
  img('bg', '背景长卷（空着用这段片段自己的画面，放大 1.25 倍来卷）'),
  img('fg', '前景条（叠在角色前、卷得更快；空着画程序草丛）', [{ key: 'fgAlpha', not: [0] }]),
  { ...P.pick('fit', '背景铺法', 'cover', [['cover', '铺满画面'], ['band', '中间一条横带（上下留纸）']]), section: '卷动' },
  { ...P.num('bandH', '横带高度（画高）', 0.56, 0.25, 1, 0.01), when: [{ key: 'fit', is: ['band'] }], section: '卷动' },
  { ...P.num('bandY', '横带中心纵向位置（画高）', 0.48, 0.2, 0.8, 0.01), when: [{ key: 'fit', is: ['band'] }], section: '卷动' },
  { ...P.num('bandLine', '横带上下描边粗细（短边）', 0.004, 0, 0.02, 0.001), when: [{ key: 'fit', is: ['band'] }], section: '卷动' },
  { ...P.num('panFrom', '卷动起点（背景可卷范围 0–1）', 0, 0, 1, 0.01), section: '卷动' },
  { ...P.num('panTo', '卷动终点（背景可卷范围 0–1）', 0.4, 0, 1, 0.01), section: '卷动' },
  { ...P.pick('panEase', '卷动快慢', 'lin', [['lin', '匀速（一直在走）'], ['io', '慢起慢停'], ['out', '先快后慢']]), section: '卷动' },
  { ...P.num('zoom', '背景放大倍数', 1, 1, 2, 0.01), section: '卷动' },
  { ...P.num('zoomTo', '背景结束时放大倍数（推镜）', 1, 1, 2, 0.01), section: '卷动' },
  { ...P.num('viewY', '背景纵向取景（0 顶 / 1 底）', 0.5, 0, 1, 0.01), section: '卷动' },
  { ...P.num('ground', '路面高度（占背景图高度）', 0.85, 0.5, 1, 0.005), section: '卷动' },
  { ...P.num('fgAlpha', '前景条不透明度（0 不画）', 1, 0, 1, 0.01), section: '前景视差' },
  { ...P.num('fgSpeed', '前景卷动倍速（相对背景）', 1.7, 0, 4, 0.05), when: [{ key: 'fgAlpha', not: [0] }], section: '前景视差' },
  { ...P.num('fgH', '前景条高度（占背景显示高度）', 0.34, 0.08, 0.8, 0.01), when: [{ key: 'fgAlpha', not: [0] }], section: '前景视差' },
  { ...P.num('fgDrop', '前景条往下沉（占背景显示高度）', 0.04, -0.2, 0.3, 0.005), when: [{ key: 'fgAlpha', not: [0] }], section: '前景视差' },
  { ...P.num('sway', '天空和远处的轻微浮动', 0, 0, 0.03, 0.001), section: '卷动' },
  { ...P.num('clouds', '飘过天空的云朵数（0 不画）', 0, 0, 5, 1), section: '远景浮动' },
  ...[
    img('cloudImg', '云朵图（空着画程序卷卷云）'),
    P.num('cloudH', '云朵大小（占背景显示高度）', 0.1, 0.03, 0.3, 0.005),
    P.num('cloudY', '云朵所在高度（占背景显示高度）', 0.12, 0, 0.5, 0.01),
    P.num('cloudDrift', '云朵自己飘的速度（画宽/秒）', 0.02, 0, 0.12, 0.002),
    P.num('cloudDepth', '云朵跟背景卷动的比例（越小越远）', 0.35, 0, 1.5, 0.05),
  ].map((p) => ({ ...p, when: [{ key: 'clouds', not: [0] }], section: '远景浮动' })),
  { ...P.num('stalks', '近处摇摆的稻穗株数（0 不画）', 0, 0, 10, 1), section: '近景稻穗' },
  ...[
    img('stalkImg', '近景稻穗图（根部朝下；空着画程序稻穗）'),
    P.num('stalkH', '近景稻穗高度（占背景显示高度）', 0.34, 0.1, 0.9, 0.01),
    P.num('stalkSway', '近景稻穗摇摆角度', 6, 0, 25, 0.5, '°'),
    P.num('stalkDepth', '近景稻穗卷动倍速（相对背景，越大越近）', 2.2, 1, 5, 0.05),
    P.num('stalkDrop', '近景稻穗根部往下沉（占背景显示高度）', 0.06, -0.2, 0.4, 0.005),
  ].map((p) => ({ ...p, when: [{ key: 'stalks', not: [0] }], section: '近景稻穗' })),
  { ...P.num('actors', '角色人数', 1, 1, 3, 1), section: '角色' },
  { ...P.num('squash', '落脚压扁和弹出伸缩强度', 0.14, 0, 0.4, 0.01), section: '角色' },
  { ...P.flag('dust', '跑动时脚下扬起小尘土', true), section: '角色' },
  { ...P.color('dustColor', '尘土颜色', '#FFFDF6'), when: [{ key: 'dust', is: [true] }], section: '角色' },
  ...actorParams(1), ...actorParams(2), ...actorParams(3),
  { ...P.num('props', '道具个数', 0, 0, 2, 1), section: '道具' },
  ...propParams(1), ...propParams(2),
  { ...P.num('bubbles', '拟声气泡个数', 1, 0, 2, 1), section: '拟声气泡' },
  ...bubbleParams(1), ...bubbleParams(2),
  { ...P.num('bubbleSize', '气泡字号（短边）', 0.045, 0.02, 0.12, 0.002), when: [{ key: 'bubbles', not: [0] }], section: '拟声气泡' },
  { ...P.pick('bubbleFont', '气泡字体', 'kuaile', effectFontOptions()), when: [{ key: 'bubbles', not: [0] }], section: '拟声气泡' },
  { ...P.color('bubbleFill', '气泡底色', '#FFFDF6'), when: [{ key: 'bubbles', not: [0] }], section: '拟声气泡' },
  { ...P.color('bubbleInk', '气泡描边和字色', E12_INK), when: [{ key: 'bubbles', not: [0] }], section: '拟声气泡' },
  { ...P.num('bubbleWiggle', '气泡停着时左右晃的角度', 4, 0, 20, 0.5, '°'), when: [{ key: 'bubbles', not: [0] }], section: '拟声气泡' },
  { ...P.num('bubbleLines', '气泡弹出时头上的冲击线条数（0 不画）', 5, 0, 9, 1), when: [{ key: 'bubbles', not: [0] }], section: '拟声气泡' },
  { ...P.text('title', '标题（| 分行；空着不画）', ''), section: '标题' },
  ...[
    P.text('sub', '副标题', ''),
    P.pick('titleFont', '标题字体', 'serif', effectFontOptions()),
    P.num('titleSize', '标题字号（短边）', 0.1, 0.03, 0.25, 0.005),
    P.color('titleColor', '标题颜色', E12_INK),
    P.num('titleX', '标题横向位置（画宽）', 0.5, 0.05, 0.95, 0.01),
    P.num('titleY', '标题顶边纵向位置（画高）', 0.06, 0, 0.8, 0.01),
    P.pick('titleAlign', '标题对齐', 'center', [['center', '居中'], ['left', '左对齐'], ['right', '右对齐']]),
    P.pick('titleEnter', '标题出场', 'pop', [['pop', '逐字弹出'], ['drop', '逐字落下'], ['type', '逐字打出'], ['fade', '逐字淡入']]),
    P.num('titleAt', '标题出现时刻', 0.3, 0, 8, 0.05, '秒', 'anim'),
    P.num('titleStagger', '标题每个字间隔', 0.07, 0, 0.4, 0.01, '秒', 'anim'),
    P.flag('titlePlate', '标题垫一块纸色底', false),
    P.num('titleWave', '标题出完后逐字轻轻起伏的幅度（占字号）', 0.06, 0, 0.3, 0.01),
  ].map((p) => ({ ...p, when: [{ key: 'title', not: [''] }], section: '标题' })),
  { ...P.num('subSize', '副标题字号（短边）', 0.04, 0.015, 0.1, 0.002), when: [{ key: 'title', not: [''] }, { key: 'sub', not: [''] }], section: '标题' },
  { ...P.color('subColor', '副标题颜色', '#E0673C'), when: [{ key: 'title', not: [''] }, { key: 'sub', not: [''] }], section: '标题' },
  { ...P.color('ink', '程序画法的描边色（小人、米粒、草丛）', E12_INK) },
  ...transParams('cut', 'cut'),
]
export { E12_PAPER }
