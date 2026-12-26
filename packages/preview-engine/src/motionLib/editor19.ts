import { E19_DATA } from './editor19Data'
import { E19_FILM_MOTIONS } from './editor19Film'
import { motionPicture } from '../motionImages'
import { MEDIA_MODES, paintMedia, type MediaMode } from '../editor19Media'
import { motion, P } from './kit'
import { FIGURES, figure } from '../editor19Art'
import { scenery, weather } from '../editor19Shot'
import { paintDirected19 } from '../editor19Stage'
import { E19_RING_ACCENT, RING_ARC_LAYOUTS, paintRingWords, ringFont, ringPlan, type RingLayout, type RingWordLook } from '../editor19Ring'
import { ringCircle } from '../editor19Circle'
import { SLOT_LOOK_PARAMS, paintScrim, paintSlotSentence, slotAnswers, slotLayout, slotLookOf, slotPlaceOf, slotTemplate } from '../editor19Slot'
import { E19_LOCK_PARAMS, layoutLockCard, lockLookOf, lockMotionOf, paintLockCard, type LockFrom, type LockMeasure, type LockOut, type LockPlaced } from '../editor19Lock'
import { C, T, R, Sel } from '../fxWgKit'
import { strParam, numParam } from '../motionParams'
import type { MotionAssetDef } from '../motion'

export const E19_MOTIONS: MotionAssetDef[] = FIGURES.map((name, k) => {
  const defaultItems = k === 18 ? '投入=100' : k === 16 || k === 17 ? '甲=30|乙=45|丙=60' : k === 19 ? '提出问题|验证答案' : k === 5 || k === 8 || k === 15 ? '投入|回报' : '问题|证据|结论'
  return {
    ...motion({
      id: 'e19-mg-' + (k + 1), name: '高级口播2 · ' + name, cat: 'e19', sec: 3.8, build: 1.3,
      note: '透明 MG 演示，按讲述内容改标题和条目。数据用名称=数值，竖线分隔。',
      params: [T('headline', '演示主题', name), T('entries', '内容（用 | 分隔）', defaultItems),
      C('highlight', '强调颜色', '#ffdd65'), C('letter', '文字颜色', '#ffffff')],
      draw: m => {
        const items = strParam(m.v, 'entries', defaultItems).split('|').map(x => x.trim()).filter(Boolean)
        const data = items.map(x => Number(x.split('=')[1]))
        figure(m.c, k, { x: m.w * .05, y: m.h * .1, w: m.w * .9, h: m.h * .8 },
          { title: strParam(m.v, 'headline', name), items: items.map(x => x.split('=')[0]!), ...(data.every(Number.isFinite) ? { nums: data } : {}) },
          Math.min(1, m.t / 1.24), m.t, strParam(m.v, 'highlight', '#ffdd65'), strParam(m.v, 'letter', '#ffffff'))
      }
    }),
    sounds: [{ at: .12, sfx: k % 2 ? 'pop' : 'whoosh-soft', gain: -14 }]
  }
})
  ;['星球视差', '远山晨曦', '都市夜色', '前景雨幕', '轻雪', '晨光'].forEach((name, k) => {
    E19_MOTIONS.push(motion({
      id: 'e19-air-' + (k + 1), name: '高级口播2 · ' + name, cat: 'e19', sec: 5, build: .8,
      note: k < 3 ? '放在抠像人物下层，景物随时间移动。' : '放在画面上层，透明天气动效。',
      params: [R('pace', '移动速度', 'anim', .2, 3, .1, 1)],
      draw: m => {
        const t = m.t * numParam(m.v, 'pace', 1)
        if (k < 3) scenery(m.c, m.w, m.h, t, k + 1)
        else weather(m.c, m.w, m.h, t, k - 2, 1)
      }
    }))
  })

// 在动效窗口独立使用时，图片位也能接真实视频、透明道具、网页录屏和模型的多角度渲染。
for (const mode of Object.keys(MEDIA_MODES) as MediaMode[]) {
  const layered = ['world', 'climate', 'vanish'].includes(mode)
  const slots = ['case', 'gallery', 'cast', 'replay'].includes(mode) ? 3 : layered || mode === 'contrast' || mode === 'screen' ? 2 : 1
  const cue = mode === 'contrast' || mode === 'screen' || mode === 'vanish'
  const treatments: [string, string][] = [['classic', '原版'], ['directed', '剧情版']]
  if (mode === 'screen') treatments.push(['read', '阅读原页'], ['recorded', '保留实录操作'])
  if (mode === 'replay') treatments.push(['sequence', '多画面接力'])
  if (mode === 'gallery') treatments.push(['street', '街景灯箱'])
  const sequenceOnly = { when: [{ key: 'treatment', is: ['sequence'] }] }
  const clickOnly = mode === 'screen' ? { when: [{ key: 'treatment', is: ['directed', 'classic'] }] } : {}
  const pos = !['model'].includes(mode), tint = !['replay', 'world', 'climate', 'prop'].includes(mode)
  const title = mode === 'prop' ? '透明道具或实物' : mode === 'model' ? '三维转台渲染' : layered ? '实景或结果' : '画面 1'
  E19_MOTIONS.push(motion({
    id: 'e19-show-' + mode, name: '高级口播2 · ' + MEDIA_MODES[mode], cat: 'e19', sec: 4, build: .45,
    note: (mode === 'replay' ? '多画面接力可放两到三幅画面，按说话顺序切换主画面。' : mode === 'gallery' ? '剧情版翻页展示。街景灯箱第一路使用实景，第二路放实际照片或透明商品。' : layered ? '第一位为背景，第二位用透明人物视频或抠像图。' : mode === 'model' ? '用已经渲染的透明三维模型视频。' : '按素材位顺序放图片、实拍、操作录屏或透明道具。') + '图片和视频放在独立画面轨，透明视频请绑定对应的片段。未选素材时保持透明。',
    params: [Sel('treatment', '镜头处理', 'look', 'classic', treatments),
    ...Array.from({ length: slots }, (_, i) => ({ ...P.image(i ? 'img' + (i + 1) : 'img', i ? layered ? '透明人物' : '画面 ' + (i + 1) : title), ...(i ? mode === 'replay' ? sequenceOnly : clickOnly : {}), ...(mode === 'gallery' && i === 2 ? { when: [{ key: 'treatment', not: ['street'] }] } : {}) })),
    ...(mode === 'contrast' ? [{ ...Sel('balance', '色温变化', 'look', 'warm', [['warm', '冷转暖'], ['cool', '暖转冷'], ['neutral', '保持原色']]), when: [{ key: 'treatment', is: ['directed'] }] }] : []),
    ...(pos ? [P.num('focusX', '目标横坐标', mode === 'prop' ? .78 : .5, .05, .95, .01), P.num('focusY', '目标纵坐标', mode === 'gallery' ? .48 : mode === 'prop' ? .41 : .5, .05, .95, .01)] : []),
    ...(mode === 'vanish' ? [{ ...P.num('magnify', '空场推近', 1, 1, 1.45, .01), when: [{ key: 'treatment', is: ['directed'] }] }] : [P.num('magnify', '画面倍率', mode === 'screen' ? 1.12 : 1, ['model', 'gallery', 'prop', 'world', 'climate'].includes(mode) ? .55 : 1, mode === 'gallery' ? 1.12 : 2.3, .01)]),
    ...(tint ? [C('accent', '强调色', '#ffda51')] : []),
    ...(cue ? [{ ...P.num('actionSec', '点击或揭开时刻（秒）', .65, .05, 3, .01), ...clickOnly }] : []),
    ...(mode === 'replay' ? [{ ...P.num('selected', '当前画面', 1, 1, 3, 1), ...sequenceOnly }] : []),
    ...(['case', 'cast', 'climate'].includes(mode) ? [P.num('selected', mode === 'climate' ? '天气（雨、雪、晴）' : '高亮对象', 1, 1, 3, 1)] : []),
    { ...P.num('pace', '动作速度', 1, .3, 2, .01), ...(mode === 'screen' ? { when: [{ key: 'treatment', not: ['recorded'] }] } : {}) }],
    draw: m => {
      const treatment = m.s('treatment', 'classic')
      const action = mode === 'screen' && (treatment === 'read' || treatment === 'recorded') ? treatment : undefined
      const mount = mode === 'gallery' && treatment === 'street' ? 'street' : undefined
      const pics = Array.from({ length: action || mode === 'replay' && treatment !== 'sequence' ? 1 : mount ? 2 : slots }, (_, i) => motionPicture(m.s(i ? 'img' + (i + 1) : 'img'))).flatMap(v => v ? [{ img: v.image, iw: v.width, ih: v.height }] : [])
      if (!pics.length || mount && pics.length !== 2 || treatment === 'sequence' && pics.length < 2) return
      const actor = layered && pics[1] ? { raw: pics[1], cut: pics[1], face: { x: .4 * m.w, y: .2 * m.h, w: .2 * m.w, h: .2 * m.h } } : undefined
      const paint = treatment === 'classic' ? paintMedia : paintDirected19
      paint(m.c, m.w, m.h, m.t, m.D, {
        mode, action, mount, balance: m.s('balance', 'warm'), clean: true, x: m.n('focusX', .5), y: m.n('focusY', mode === 'model' ? .41 : .5),
        scale: m.n('magnify', 1), color: m.s('accent', '#ffda51'), cue: m.n('actionSec', .65), phase: m.n('selected', 1), tempo: m.n('pace', 1)
      }, pics, actor)
    }
  }))
}

E19_MOTIONS.push(...E19_DATA, ...E19_FILM_MOTIONS)

// 风格10「重点环绕」的并列重点词：单独上轨用，排版和整片效果 fx-e19-s10 同一套。
E19_MOTIONS.push(motion({
  id: 'e19-ring-words', name: '高级口播2 · 并列重点词', cat: 'e19', sec: 4, build: 1.2,
  note: '并列重点词摆在人物头顶、两侧或沿圆弧排开，依次出现，低饱和黄、不描边。按画面里的人调「头部中心」和「脸高」；配「圆圈聚焦」效果时排法选「沿圆弧排开」。',
  params: [T('entries', '重点词（| 分隔，1–4 个）', '运动服|街头潮服|宗教服饰'), T('heading', '小标题（可空）', ''),
  Sel('arrange', '排法', 'look', 'auto', RING_ARC_LAYOUTS.map(([v, l]) => [v, v === 'auto' ? '自动' : l] as [string, string])),
  { ...R('headX', '头部中心（横向）', 'transform', 0, 1, .01, .5), when: [{ key: 'arrange', not: ['arc'] }] }, { ...R('headY', '头部中心（纵向）', 'transform', .1, .9, .01, .42), when: [{ key: 'arrange', not: ['arc'] }] }, { ...R('headSize', '脸高占画面高', 'transform', .08, .7, .01, .26), when: [{ key: 'arrange', not: ['arc'] }] },
  { ...R('circleSize', '圆圈半径（占画面短边）', 'transform', .2, .48, .005, .36), when: [{ key: 'arrange', is: ['arc'] }] }, { ...R('circleX', '圆圈左右移动（画面比例）', 'transform', -.3, .3, .005, 0), when: [{ key: 'arrange', is: ['arc'] }] }, { ...R('circleY', '圆圈上下移动（画面比例）', 'transform', -.3, .3, .005, 0), when: [{ key: 'arrange', is: ['arc'] }] },
  R('textSize', '字号（倍数）', 'look', .6, 1.6, .01, 1), R('gapK', '间距（倍数）', 'look', .5, 2, .01, 1),
  { ...R('stagger', '依次出现间隔', 'anim', 0, 1.5, .01, .35), unit: '秒' },
  Sel('tone', '着色', 'look', 'accent', [['accent', '全部用重点色'], ['latest', '只亮最新一个'], ['white', '全部用文字色']]),
  C('highlight', '重点色', E19_RING_ACCENT), { ...C('letter', '文字颜色', '#ffffff'), whenAny: [{ key: 'heading', not: [''] }, { key: 'tone', not: ['accent'] }] }, R('soft', '柔和投影', 'look', 0, 1, .01, .6)],
  draw: m => {
    const words = strParam(m.v, 'entries', '').split('|').map(x => x.trim()).filter(Boolean).slice(0, 6)
    if (!words.length) return
    const heading = strParam(m.v, 'heading', '')
    const font = ringFont('', 'word')
    const look: RingWordLook = {
      ink: strParam(m.v, 'letter', '#ffffff'), accent: strParam(m.v, 'highlight', E19_RING_ACCENT), family: font.family, weight: font.weight,
      shadow: numParam(m.v, 'soft', .6), color: strParam(m.v, 'tone', 'accent') as RingWordLook['color'], enter: 'rise', enterSec: .2, leave: 'cut', leaveSec: .2
    }
    const arrange = strParam(m.v, 'arrange', 'auto') as RingLayout
    const faceH = m.h * numParam(m.v, 'headSize', .26), faceW = faceH * .75
    let face = { x: m.w * numParam(m.v, 'headX', .5) - faceW / 2, y: m.h * numParam(m.v, 'headY', .42) - faceH / 2, w: faceW, h: faceH }
    // 沿圆弧排：圆和「圆圈聚焦」效果的默认版面是同一个（含圈线）；排不下时也绕着这个圆摆
    let circle: { cx: number; cy: number; r: number } | undefined
    if (arrange === 'arc') {
      const g = ringCircle(m.w, m.h, numParam(m.v, 'circleSize', .36), numParam(m.v, 'circleX', 0), numParam(m.v, 'circleY', 0))
      circle = { ...g, r: g.r + Math.min(m.w, m.h) * .019 }
      face = { x: circle.cx - circle.r * .714, y: circle.cy - circle.r * .488, w: circle.r / .7, h: circle.r / .82 }
    }
    const plan = ringPlan((text, size) => { m.c.font = `${look.weight} ${size}px ${look.family}`; return m.c.measureText(text).width }, words, heading,
      arrange, {
        W: m.w, H: m.h, face, size: numParam(m.v, 'textSize', 1), gap: numParam(m.v, 'gapK', 1), headGap: .012, dx: 0, dy: 0, floor: m.h * (m.h > m.w * 1.2 ? .6 : .84),
      ...(circle ? { circle, keep: circle.cy - circle.r } : {})
    })
    const stagger = numParam(m.v, 'stagger', .35)
    paintRingWords(m.c, plan, words.map((text, i) => ({ text, at: .1 + i * stagger })), heading, m.t, m.D, look)
  }
}))

// 风格12「滚轮填空」的关键句：单独上轨用，版面和滚轮画法与整片效果 fx-e19-s12 同一套。
const slotOwn=SLOT_LOOK_PARAMS.filter(p=>!['colX','colY','colW','titleSize','scrim'].includes(p.key))
E19_MOTIONS.push(motion({
  id:'e19-slot-sentence',name:'高级口播2 · 填空句',cat:'e19',sec:5,build:3,
  note:'带空格的关键句：答案按时间滚进空格，末尾 √ 盖朱红印块、× 划掉。换行用 /，空格用【】。',
  params:[T('sentence','关键句（【】是空格，/ 换行）','作品要做给/【】看'),T('answers','空格答案（| 分隔；末尾 √ 盖印、× 划掉）','所有人×|某一群人√'),
    {...R('answerDelay','第一个答案几秒滚进来','anim',0,5,.05,.6),unit:'秒'},{...R('answerGap','下一个答案隔多久','anim',.1,4,.05,1),unit:'秒'},
    ...slotOwn,
    R('posX','关键句左右位置（画面比例）','transform',0,1,.005,.06),R('posY','关键句上下位置（画面比例）','transform',0,1,.005,.45),
    R('boxW','关键句最大宽度（画面比例）','transform',.2,.94,.005,.42),R('textScale','关键句字号（倍数）','look',.6,1.5,.01,1),
    R('shade','关键句一侧压暗（0 = 不压）','look',0,.9,.01,0)],
  draw:m=>{
    const raw=strParam(m.v,'sentence','').replace(/\s*[\/／]\s*/g,'\n')
    if(!raw)return
    const look=slotLookOf(m.v)
    const fills=slotAnswers(strParam(m.v,'answers',''),slotTemplate(raw).blanks,numParam(m.v,'answerDelay',.6),numParam(m.v,'answerGap',1))
    const measure=(text:string,size:number):number=>{m.c.font=`${look.weight} ${size}px ${look.family}`;return m.c.measureText(text).width}
    const place={...slotPlaceOf(m.v),size:numParam(m.v,'textScale',1),dx:0,dy:0,width:1}
    // 单独上轨时位置直接按画面比例放：横屏竖屏都用同一组参数
    const x=m.w*numParam(m.v,'posX',.06),w=m.w*numParam(m.v,'boxW',.42)
    const align=place.align==='auto'?'left':place.align
    const size=Math.min(m.w,m.h)*.092*place.size
    const layout=slotLayout(measure,raw,fills,{x:align==='center'?x-w/2:x,y:m.h*numParam(m.v,'posY',.45),w,anchor:'middle',align},size,place.lineGap,place.history)
    paintScrim(m.c,m.w,m.h,layout,numParam(m.v,'shade',0))
    paintSlotSentence(m.c,layout,fills,m.t,m.t,look,measure)
  }
}))

// 风格13「锁头大字」的字卡：单独上轨用，排版和甩入动画与整片效果 fx-e19-s13 同一套。
const lockShared = E19_LOCK_PARAMS.filter(p => ['ink','green','whiteFont','greenFont','italic','bigSize','smallSize','maxWidth','overlap','shadow','halo','hair','enterSec','stagger','travel','blur','drift','driftSec','exitSec','sweep','sweepColor','sweepDelay','sweepSec','glowColor','glowSec'].includes(p.key))
E19_MOTIONS.push(motion({
  id: 'e19-lock-card', name: '高级口播2 · 甩入字卡', cat: 'e19', sec: 3, build: .5,
  note: '小引子 + 超大关键词 + 尾字，带拖影甩进来。按人脸位置摆（添加时自动填入当前人脸，不会被避让挪走）：头后卡放在抠像人像下面，头会挡住大词下部；身前卡压在胸前、不盖嘴。带引号的大词会发辉光。',
  params: [T('lead', '引子', '我以前特别'), T('big', '超大关键词', '害怕'), T('tail', '尾字（可空）', ''),
    Sel('place', '放在哪', 'transform', 'behind', [['behind', '头顶（放到人像下面）'], ['front', '胸前']]),
    Sel('tone', '大词颜色', 'look', 'green', [['green', '绿色斜体'], ['white', '超粗白字']]),
    R('faceX', '人脸中心·水平（画面比例）', 'transform', 0, 1, .005, .5),
    R('faceY', '人脸中心·垂直（画面比例）', 'transform', 0, 1, .005, .44),
    R('faceH', '脸高（画面高比例）', 'transform', .08, .5, .005, .2),
    { ...R('cover', '头最多挡住大词的高度比例', 'transform', 0, .65, .01, .42), when: [{ key: 'place', is: ['behind'] }] },
    { ...R('frontY', '胸前高度（中心）', 'transform', .4, .92, .005, .68), when: [{ key: 'place', is: ['front'] }] },
    Sel('from', '入场方向', 'anim', 'up', [['up', '从下往上'], ['left', '从左'], ['right', '从右'], ['down', '从上往下']]),
    Sel('exit', '退场方式', 'anim', 'fling', [['fling', '横向甩出'], ['fade', '淡出'], ['blink', '闪一下'], ['cut', '停到最后']]),
    ...lockShared.map(p => p.key === 'hair' ? { ...p, when: [{ key: 'place', is: ['behind'] }] } : p)],
  draw: m => {
    const big = strParam(m.v, 'big', '')
    if (!big) return
    const front = strParam(m.v, 'place', 'behind') === 'front'
    const out = strParam(m.v, 'exit', 'fling') as LockOut
    const card: LockPlaced = {
      pos: front ? 'front' : 'behind', lead: strParam(m.v, 'lead', ''), big, tail: strParam(m.v, 'tail', ''),
      ink: strParam(m.v, 'tone', 'green') === 'white' ? 'white' : 'green', sweep: true,
      t: .05, end: m.D, hold: out === 'cut', group: 0, enter: strParam(m.v, 'from', 'up') as LockFrom, leave: out
    }
    const measure: LockMeasure = (font, text) => {
      m.c.font = font
      const r = m.c.measureText(text)
      const size = parseFloat(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? '40')
      return { w: r.width, asc: r.actualBoundingBoxAscent || size * .82, desc: Math.max(r.actualBoundingBoxDescent || 0, size * .06) }
    }
    const faceH = m.h * numParam(m.v, 'faceH', .2), faceW = faceH * .75
    const face = { x: m.w * numParam(m.v, 'faceX', .5) - faceW / 2, y: m.h * numParam(m.v, 'faceY', .44) - faceH / 2, w: faceW, h: faceH }
    const look = lockLookOf(m.v)
    const layout = layoutLockCard(measure, card, { W: m.w, H: m.h, face, hair: numParam(m.v, 'hair', .3), hidden: front ? 0 : Math.max(.001, numParam(m.v, 'cover', .42)) }, look,
      { behindX: 0, behindY: 0, frontX: 0, frontY: numParam(m.v, 'frontY', .68) })
    paintLockCard(m.c, card, layout, m.t, lockMotionOf(m.v, m.w, m.h), look,
      { sweep: m.v['sweep'] !== false, sweepDelay: numParam(m.v, 'sweepDelay', .45), sweepSec: numParam(m.v, 'sweepSec', .25), glowSec: numParam(m.v, 'glowSec', .6), halo: numParam(m.v, 'halo', .55) })
  }
}))
