import { BOARD_CARDS, BOARD_SURFACES, BOARD_PALETTES } from '@kb/project-schema'
import { cardSize, drawBoardCard, layoutOf } from '../fxBoardCards'
import { paintSurface, STUDIO_SURFACES } from '../fxBoardKit'
import { specOf } from '../fxBoardSpec'
import { studioEnter } from '../fxBoardDraw'
import { ramp } from '../fxBoardTheme'
import { STUDIO_LOOK_PARAMS, WHITE_LOOK_PARAMS, themesOf } from '../fxBoardLooks'
import { motionPicture } from '../motionImages'
import type { MotionAssetDef, MotionCategory } from '../motion'
import type { MotionParamDef } from '../motionParams'
import { motion, P } from './kit'

const categories: Record<(typeof BOARD_CARDS)[number][2], MotionCategory> = {
  titles: 'boardtitle',
  cards: 'boardcard',
  data: 'boarddata',
  demos: 'boarddemo'
}
const look = (key: string): MotionParamDef => [...STUDIO_LOOK_PARAMS, ...WHITE_LOOK_PARAMS].find((p) => p.key === key)!
/** 读数字字体的卡 */
const NUMBER_CARDS = new Set(['hook-num', 'nameplate', 'chapter', 'number', 'num-compare', 'percent', 'bars', 'formula', 'line', 'savescore', 'steps', 'flow', 'end', 'qa', 'trio'])
/** 有卡片外框（读卡片质感）的干货风卡：上卡下人的都有，叠在人物上的只有金句卡 */
const SHELL_CARDS = new Set(BOARD_CARDS.filter((r) => r[3] === 'studio' && r[4] === 'B').map((r) => r[0] as string).concat(['quote']))
/** 白板风里有手写字的场景 */
const HAND_CARDS = new Set(['strike', 'step', 'board-compare', 'board-shot', 'board-quote', 'mindmap', 'outro'])
/** 白板风里有便签的场景 */
const NOTE_CARDS = new Set(['top-card', 'note-wall', 'step', 'board-chat', 'board-compare', 'mindmap', 'comment'])
/** 小类 / 补充一行的意思（kind 字段） */
const KIND_LABEL: Record<string, string> = {
  warn: '类型：risk 风险 / info 提示 / law 规定',
  checklist: '结论一行',
  end: '收藏提示那一行',
  savescore: '第二幕的大字（默认「整体提了一档」）',
  line: '重点数值后面的单位'
}
const PAN_PAPERS = new Set(['grid', 'ruled', 'dot', 'kraft', 'cork'])
// 每张卡实际读哪些字（2026-11-29 参数体检：读不到的不开参数）
const STUDIO_NO_NOTE = new Set(['flip', 'nameplate', 'warn', 'chapter'])
const WHITE_NOTE_CARDS = new Set(['board-quote', 'mindmap'])
const NO_ITEMS = new Set(['hook', 'question', 'warn', 'board-quote'])
const SOURCE_CARDS = new Set(['number', 'num-compare', 'percent', 'bars', 'timeline', 'table', 'compare', 'formula', 'checklist', 'trio', 'savescore', 'line', 'steps', 'end'])
/** 标题固定用黑体的卡（字号小、要看得清） */
const SANS_TITLE = new Set(['warn', 'qa'])
/** 叠在人物上、字写在底色块上的卡（底色参数不画背景也起作用） */
const BASE_ON_FOOT = new Set(['hook', 'question', 'hook-num', 'term', 'nameplate', 'warn'])
/** 白板风里不歪不斜的场景（索引条、票根、信封都端正放） */
const NO_JIT = new Set(['list', 'board-number', 'outro'])
const NOTE_LABEL: Record<string, string> = {
  'board-quote': '手写署名',
  mindmap: '右下手写一句',
  quote: '署名',
  qa: '提问的人',
  chat: '对话下面一行小字',
  end: '标题上面的小字',
  term: '词条胶囊',
  'hook-num': '数字右边的小页签',
  hook: '标题上面的小页签',
  question: '标题上面的小页签'
}

export const BOARD_MOTIONS: MotionAssetDef[] = [
  ...BOARD_SURFACES.map(([id, name]) =>
    motion({
      id: 'er2-board-bg-' + id,
      name,
      cat: 'boardbg',
      sec: 6,
      exit: 0.24,
      note: '讲解板的纸面 / 底色。可放在文字、人物或透明动画下面。',
      // 素白纸上没有格线可挪；牛皮纸、软木板的底色是固定的纸色，配色只改得到格线本的纸色和页边线
      params: [
        ...(!STUDIO_SURFACES.has(id) && id !== 'kraft' && id !== 'cork' ? [P.pick('palette', '配色', 'classic', BOARD_PALETTES.map(([a, b]): [string, string] => [a, b]))] : []),
        // 干货风底色上只有一层很淡的点阵，挪了看不出来（2026-11-29 参数体检），只给纸面开平移
        ...(PAN_PAPERS.has(id) ? [P.flag('pan', '缓慢平移', true)] : [])
      ],
      draw: (m) => {
        const th = themesOf((k, d) => (k === 'paper' ? id : k === 'base' ? id : k === 'palette' ? m.s('palette', 'classic') : d))
        const off = m.b('pan', true) ? m.T * 18 * (m.w / 1080) : 0
        paintSurface(m.c, m.w, m.h, id, th, Math.min(m.w, m.h) / 1080, -off, -off * 0.34)
      }
    })
  ),
  ...BOARD_CARDS.map(([id, name, group, family, , title, items, hint]) => {
    const isImage = id === 'shot' || id === 'board-shot'
    const white = family === 'board'
    const layout = layoutOf(id, '')
    const hero = !white && layout === 'A' && !SHELL_CARDS.has(id)
    const cardLook: MotionParamDef[] = white
      ? [
        { ...look('paper'), when: [{ key: 'backdrop', is: [true] }] },
        look('palette'),
        look('boardTitleFont'),
        ...(id === 'board-quote' || id === 'mindmap' ? [{ ...look('handFont'), when: [{ key: 'note', not: [''] }] }] : HAND_CARDS.has(id) ? [look('handFont')] : []),
        ...(NOTE_CARDS.has(id) ? [look('noteKind')] : []),
        look('boardMotion'),
        ...(NO_JIT.has(id) ? [] : [look('tilt'), look('seed')])
      ]
      : [
        ...(layout === 'C' || BASE_ON_FOOT.has(id) ? [look('base')] : [{ ...look('base'), when: [{ key: 'backdrop', is: [true] }] }]),
        look('accent'),
        ...(SHELL_CARDS.has(id) ? [look('finish')] : []),
        ...(SANS_TITLE.has(id) ? [] : [look('titleFont')]),
        ...(NUMBER_CARDS.has(id) ? [look('numberFont')] : []),
        ...(hero ? [] : [look('entrance')])
      ]
    return motion({
      id: 'er2-board-' + id,
      name,
      cat: categories[group],
      sec: 6,
      build: 2.15,
      exit: 0.24,
      note: `「讲解板」${white ? '白板风' : '干货风'}卡片：${hint}。条目用分号分隔；「文字｜说明」带一行小字；数据写「名称=数值」；开头 ✓ × ○ ★ ~ 是打勾、打叉、圈出、重点、擦掉；**词** 标重点。`,
      params: [
        P.text('title', '标题（**词** 标重点）', title),
        ...((white ? WHITE_NOTE_CARDS.has(id) : !STUDIO_NO_NOTE.has(id)) ? [P.text('note', NOTE_LABEL[id] ?? (white ? '手写一句' : '栏目小字'), '')] : []),
        ...(NO_ITEMS.has(id) ? [] : [P.text('items', '条目', items)]),
        ...(SOURCE_CARDS.has(id) ? [P.text('source', '来源 / 提示', '')] : []),
        ...(id === 'warn'
          ? [P.pick('kind', '类型', 'risk', [['risk', '风险'], ['info', '提示'], ['law', '规定']])]
          : KIND_LABEL[id]
            ? [P.text('kind', KIND_LABEL[id]!, '')]
            : []),
        P.flag('backdrop', '绘制整屏背景', false),
        ...cardLook,
        ...(isImage
          ? [
            P.image('img', '截图或视频'),
            P.text('target', '标注矩形 x,y,w,h（0–1）', '0.1,0.4,0.6,0.16'),
            // 截图运镜要有图才看得出来
            {
              ...P.pick('focus', '截图运镜', 'auto', [
                ['auto', '自动（长图滚动、横图推近）'],
                ['zoom', '推近'],
                ['scroll', '长图滚动'],
                ['none', '不动']
              ]),
              when: [{ key: 'img', not: [''] }]
            }
          ]
          : []),
        P.num('size', '尺寸', 0.9, 0.25, 1, 0.01),
        P.num('posX', '水平位置', 0.5, 0, 1, 0.01),
        P.num('posY', '垂直位置', id === 'top-card' ? 0.22 : white ? 0.45 : 0.3, 0, 1, 0.01)
      ],
      draw: (m) => {
        const th = themesOf((k, d) => (k === 'tilt' ? String(m.n('tilt', 1)) : m.s(k, d)))
        if (m.b('backdrop')) paintSurface(m.c, m.w, m.h, white ? th.white.surface : m.s('base', 'carbon'), th, Math.min(m.w, m.h) / 1080)
        const raw = motionPicture(m.s('img'))
        const spec = {
          ...specOf(id, { title: m.s('title'), note: m.s('note'), items: m.s('items'), source: m.s('source', ''), kind: m.s('kind', ''), target: m.s('target', ''), focus: m.s('focus', 'auto') }),
          t: m.T,
          dur: m.D,
          layout: layout,
          image: raw ? { img: raw.image, iw: raw.width, ih: raw.height } : null
        }
        const sz = m.n('size', 0.9)
        const bw = m.w * sz,
          bh = m.h * sz
        const box = { x: m.w * m.n('posX', 0.5) - bw / 2, y: m.h * m.n('posY', 0.3) - bh * (white ? 0.5 : 0.3), w: bw, h: bh }
        // 叠在人物上的卡和顶部横幅：横屏时卡片放得很大，按 posY 算出的位置会顶出画面上沿（问号圆章、横幅上沿），
        // 卡片实际占的那块上下各留 44 设计像素（盖住圆章 / 歪斜伸出的部分）
        if (hero || id === 'top-card') {
          const cs = cardSize(spec, th)
          const k = Math.min(bw / cs.w, bh / cs.h)
          const ch = cs.h * k,
            pad = 44 * k
          const top = box.y + (id === 'top-card' ? (bh - ch) / 2 : 0)
          // 卡片高到上下留不出边（横屏的术语注解按高度撑满框）时不挪，垂直位置照旧起作用
          if (ch + pad * 2 <= m.h) box.y += Math.max(pad, Math.min(m.h - ch - pad, top)) - top
        }
        const c = m.c
        c.save()
        if (!white && !hero) {
          c.translate(box.x, box.y)
          c.globalAlpha *= studioEnter(c, m.s('entrance', 'rise'), ramp(m.T, 0, 0.36), bw, bh * 0.5)
          drawBoardCard(c, th, spec, { x: 0, y: 0, w: bw, h: bh }, { align: 'center' })
        } else drawBoardCard(c, th, spec, box, { align: 'center', valign: id === 'top-card' ? 'middle' : 'top' })
        c.restore()
      }
    })
  })
]
