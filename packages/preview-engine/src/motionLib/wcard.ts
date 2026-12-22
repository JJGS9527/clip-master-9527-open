/**
 * 动效窗口「白卡讲解」（律动图文 风格5 的零件，可单独拖到任何视频上）：
 * 53 种卡片（开场 / 观点 / 清单 / 对比 / 数据 / 证据 / 人物与结尾）、5 款人名条、标签条、字幕胶囊、免责声明条、12 种纸面背景。
 * 每种卡只开它用得上的字段和外观调节（fxWcardCards.ts 的 WCARD_KNOBS）。
 */
import { WCARD_CARDS, WCARD_NAME_STYLES, WCARD_PAPERS, type WcardGroup } from '@kb/project-schema'
import { WCARD_KNOBS, drawWcardCard, wcardChrome } from '../fxWcardCards'
import { WCARD_ACCENT_OPTIONS, WCARD_PAPER_OPTIONS, drawWcardPaper, wcardItems, wcardTheme, type WcardMark } from '../fxWcardKit'
import { wcardCaption, wcardChip, wcardLegal, wcardName } from '../fxWcardTags'
import { wcardLookOf, wcardLookParams } from '../fxWcardKnobs'
import { motionPicture } from '../motionImages'
import type { MotionParamDef } from '../motionParams'
import type { MotionAssetDef, MotionCategory } from '../motion'
import { motion, P } from './kit'

const accentP = P.pick('accent', '强调色', 'green', WCARD_ACCENT_OPTIONS)
const paperP = P.pick('paper', '纸面', 'warm', WCARD_PAPER_OPTIONS)
const pos = (x: number, y: number) => [P.num('posX', '水平位置', x, 0, 1, 0.01), P.num('posY', '垂直位置', y, 0, 1, 0.01)]
const enterSec = (def: number): MotionParamDef => P.num('enterSec', '入场时长', def, 0.1, 2, 0.05, '秒', 'anim')
const CATS: Record<Exclude<WcardGroup, 'media'>, MotionCategory> = {
  open: 'wcardopen',
  point: 'wcardpoint',
  list: 'wcardlist',
  vs: 'wcardvs',
  data: 'wcarddata',
  proof: 'wcardproof',
  end: 'wcardend'
}
/** 这几张卡默认不用强调色（红色价签、金色警告），强调色参数不开 */
const NO_ACCENT = new Set(['price', 'avoid'])
const FIELD_LABEL: Record<string, [string, string]> = {
  t: ['title', '标题'],
  k: ['kicker', '栏目小字'],
  n: ['note', '补充说明 / 按钮文字'],
  i: ['items', '条目'],
  s: ['source', '来源']
}

export const WCARD_MOTIONS: MotionAssetDef[] = [
  ...WCARD_CARDS.filter(([, , group]) => group !== 'media').map(([id, name, group, layout, title, items, kicker, note]) => {
    const onPaper = layout !== 'overlay'
    const knobs = WCARD_KNOBS[id]!
    const ex: Record<string, string> = { title, kicker, note, items, source: '' }
    const fields = Array.from(knobs.f).map((f) => FIELD_LABEL[f]!)
    // 纸面卡（没有白卡底）：纸色总在（压在画面上时垫的底板）；白卡 / 深色卡：铺了纸面背景才看得见纸色
    const paper: MotionParamDef = wcardChrome(id) === 'none' ? paperP : { ...paperP, when: [{ key: 'backdrop', is: [true] }] }
    return motion({
      id: 'er2-wcard-' + id,
      name,
      cat: CATS[group as Exclude<WcardGroup, 'media'>],
      sec: 6,
      build: 2.4,
      exit: 0.24,
      note: '「白卡讲解」的卡片，可单独压在口播上。条目用分号分隔：✓ / ✗ 开头标对错，数据写「名称=数值」，聊天写「谁:话」（我: 在右边）。** 包住的词用强调色。',
      params: [
        ...fields.map(([key, label]) => P.text(key, label, ex[key] ?? '')),
        ...(id === 'shot' ? [P.image('img', '截图'), P.text('target', '高亮框 x,y,w,h（0–1）', '0.2,0.25,0.6,0.5')] : []),
        ...(NO_ACCENT.has(id) ? [] : [accentP]),
        P.flag('backdrop', '铺纸面背景', onPaper),
        paper,
        P.num('size', '卡片宽度（按短边）', 0.86, 0.3, 1.6, 0.01),
        ...pos(0.5, onPaper ? 0.45 : 0.2),
        ...wcardLookParams([id])
      ],
      draw: (m) => {
        const th = wcardTheme(m.s('accent', 'green'), m.s('paper', 'warm'))
        const backdrop = m.b('backdrop', onPaper)
        if (backdrop) drawWcardPaper(m.c, m.w, m.h, th, m.t)
        const w = Math.min(m.w * 0.96, m.S * m.n('size', 0.86))
        const cy = m.h * m.n('posY', onPaper ? 0.45 : 0.2)
        const half = Math.max(m.h * 0.12, Math.min(cy, m.h - cy) * 0.96)
        const raw = id === 'shot' ? motionPicture(m.s('img')) : null
        drawWcardCard(m.c, {
          id,
          title: m.s('title'),
          kicker: m.s('kicker'),
          note: m.s('note'),
          source: m.s('source'),
          items: wcardItems(m.s('items')),
          box: { x: m.w * m.n('posX', 0.5) - w / 2, y: cy - half, w, h: half * 2 },
          valign: 'center',
          t: m.T,
          S: m.S,
          th,
          onFootage: !backdrop,
          image: raw ? { img: raw.image, iw: raw.width, ih: raw.height } : null,
          target: m.s('target'),
          look: wcardLookOf(m.v)
        })
      }
    })
  }),
  ...WCARD_NAME_STYLES.map(([style, label]) =>
    motion({
      id: 'er2-wcard-name-' + style,
      name: '人名条 · ' + label,
      cat: 'wcardtag',
      sec: 5,
      build: 0.6,
      exit: 0.3,
      note: '名字、头衔、资质编号。放在头顶上方，不要压脸。',
      params: [
        P.text('name', '名字', '小美'),
        P.text('role', '头衔', '彩妆师 · 从业八年'),
        // 头像胶囊只有一行头衔
        ...(style === 'pill' ? [] : [P.text('extra', '第二行小字', '口红选色课主理人')]),
        accentP,
        P.num('nameSize', '人名条尺寸', 1, 0.5, 2, 0.01),
        ...pos(0.06, 0.06),
        enterSec(0.5)
      ],
      draw: (m) =>
        wcardName(
          m.c,
          style,
          m.s('name'),
          m.s('role'),
          style === 'pill' ? '' : m.s('extra'),
          m.w * m.n('posX', 0.06),
          m.h * m.n('posY', 0.06),
          m.w * 0.9,
          m.S * m.n('nameSize', 1),
          m.k(0, m.n('enterSec', 0.5)),
          wcardTheme(m.s('accent', 'green'))
        )
    })
  ),
  motion({
    id: 'er2-wcard-chip',
    name: '标签条',
    cat: 'wcardtag',
    sec: 3,
    build: 0.6,
    exit: 0.24,
    note: '白色圆角标签，一句短话 + 绿 ✓ / 红 ✗。适合压在配图上、人物小窗上方。',
    params: [
      P.text('text', '文字', '在**手背上**试色'),
      P.pick('mark', '图标', 'no', [
        ['ok', '绿 ✓'],
        ['no', '红 ✗'],
        ['none', '不加']
      ]),
      // 红 ✗ 时强调词跟着用红色，强调色只在 ✓ / 不加图标时起作用
      { ...accentP, when: [{ key: 'mark', is: ['ok', 'none'] }] },
      P.num('size', '字号', 0.038, 0.02, 0.08, 0.001),
      ...pos(0.06, 0.62),
      enterSec(0.45)
    ],
    draw: (m) => {
      const mark = m.s('mark', 'no')
      wcardChip(m.c, m.s('text'), m.w * m.n('posX', 0.06), m.h * m.n('posY', 0.62), m.S * m.n('size', 0.038), (mark === 'none' ? '' : mark) as WcardMark, wcardTheme(m.s('accent', 'green')), m.k(0, m.n('enterSec', 0.45)), m.w * 0.9)
    }
  }),
  motion({
    id: 'er2-wcard-caption',
    name: '字幕胶囊',
    cat: 'wcardtag',
    sec: 3,
    build: 0.3,
    exit: 0.15,
    note: '深色胶囊白字，一屏 2–4 个词，放在画面下方约 3/4 高度。',
    params: [
      P.text('text', '文字', '先照顾好**自己**'),
      accentP,
      P.num('capSize', '字幕字号', 1, 0.5, 2, 0.01),
      P.num('capBg', '底色不透明度', 0.86, 0, 1, 0.01),
      P.num('posY', '垂直位置', 0.75, 0.1, 0.95, 0.01),
      enterSec(0.2)
    ],
    draw: (m) =>
      wcardCaption(m.c, m.s('text'), m.w / 2, m.h * m.n('posY', 0.75), m.w * 0.86, m.S * m.n('capSize', 1), wcardTheme(m.s('accent', 'green')), m.k(0, m.n('enterSec', 0.2)), m.n('capBg', 0.86))
  }),
  motion({
    id: 'er2-wcard-legal',
    name: '免责声明条',
    cat: 'wcardtag',
    sec: 5,
    build: 0.3,
    exit: 0.24,
    note: '画面最底下一道深色细条，放风险提示、资质说明等小字。',
    params: [P.text('text', '文字', '个人使用体验分享，不构成购买建议。'), P.num('legalSize', '条高与字号', 1, 0.5, 2.5, 0.01), enterSec(0.3)],
    draw: (m) => wcardLegal(m.c, m.s('text'), m.w, m.h, m.S * m.n('legalSize', 1), m.k(0, m.n('enterSec', 0.3)))
  }),
  ...WCARD_PAPERS.map(([id, name, , , pattern]) =>
    motion({
      id: 'er2-wcard-paper-' + id,
      name: '纸面 · ' + name,
      cat: 'wcardbg',
      sec: 6,
      exit: 0.24,
      note: '白卡讲解的纸面背景，一团柔光缓慢漂移。可放在卡片和人物小窗下面。',
      params: [...(pattern === 'glow' ? [accentP] : []), P.flag('drift', '柔光缓慢漂移', true)],
      draw: (m) => drawWcardPaper(m.c, m.w, m.h, wcardTheme(m.s('accent', 'green'), id), m.t, m.b('drift', true))
    })
  )
]
