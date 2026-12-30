/**
 * 动效「便利签」几类（er2n-）：律动图文 风格2 的零件，单独拿出来也能用（拖到时间线上自己改字 / 换素材）。
 * - notebg 纸面背景 b01–b34（整屏）；notetitle 标题页 t01–t10；notekw 关键词 k01–k12；
 * - notenote 笔记 n01–n12；noteflow 流程 p01–p12；notedata 数据 d01–d10；
 * - notemat 素材 m01–m12 / g01–g10（图片位默认收同时间轨道上的素材）；notedoodle 手绘装饰 h01–h12；
 * - notesub 字幕 s01–s10；notemg 句子版式 v01–v10（没有真人时两段 B-roll 之间写当前这句）；
 * - noteanim MG 演示 a01–a24（界面演示动画：时间线剪一刀、AI 对话、大纲生成……）；noterec 软件录屏 r01–r10（录屏装进窗口 / 设备里）。
 * 画法都在引擎的 fxNote*.ts（整片效果 fx-er2-s2 用的同一套），这里只是包成动效：给区域、读参数、转时间。
 * paper = 底下要不要垫一张纸（不垫就是透明的，直接叠在画面上）。
 */
import type { MotionAssetDef } from '../motion'
import type { MotionSoundCue } from '../motionSound'
import { motionPicture } from '../motionImages'
import { hand, prog, NOTE_PALS, notePalOf, type Box, type NE, type Pict } from '../fxNoteKit'
import { NOTE_BG_DESIGNS, drawNoteBg, notePalOn } from '../fxNoteBgs'
import { NOTE_KW_DESIGNS, NOTE_SUB_DESIGNS, NOTE_TITLE_DESIGNS } from '../fxNoteWords'
import { NOTE_DATA_DESIGNS, NOTE_FLOW_DESIGNS, NOTE_NOTE_DESIGNS } from '../fxNoteInfo'
import { NOTE_DOODLE_DESIGNS, NOTE_MAT_DESIGNS, NOTE_MULTI_DESIGNS, NOTE_NARR_DESIGNS } from '../fxNoteMedia'
import { NOTE_DEMO_DESIGNS, NOTE_DEMO_NO_ITEMS, NOTE_DEMO_NO_NOTE } from '../fxNoteDemo'
import { NOTE_REC_DESIGNS } from '../fxNoteRec'
import { P, motion, type M, type MotionSpec } from './kit'

const PAL = P.pick('pal', '笔色', 'classic', NOTE_PALS.map((p) => [p.id, p.name]))
const PAPER = P.pick('paper', '底下垫纸', 'none', [['none', '不垫（透明，叠在画面上）'], ...NOTE_BG_DESIGNS.map((d) => [d.id, `${d.id} ${d.name.split('（')[0]}`] as [string, string])])
const POS_Y = (def: number): ReturnType<typeof P.num> => P.num('posY', '竖向位置（0 顶 / 1 底）', def, 0.05, 0.95, 0.01)
const SIZE = P.num('size', '大小', 1, 0.4, 1.8, 0.02)
const short = (name: string): string => name.split('（')[0] ?? name
const explain = (name: string): string => /（(.*)）/.exec(name)?.[1] ?? name
const withSound = (spec: MotionSpec, sounds: MotionSoundCue[]): MotionAssetDef => ({ ...motion(spec), sounds })

function envOf(m: M): NE {
  // 垫了深色纸（黑板 / 蓝图 / 夜读本）时墨换浅色，不然字看不见
  return { ctx: m.c, W: m.w, H: m.h, S: Math.min(m.w, m.h), land: m.L, t: m.t, pal: notePalOn(notePalOf(m.s('pal', 'classic')), m.s('paper', 'none')) }
}
function zoneOf(m: M, fw: number, fh: number, landW = fw, landH = fh): Box {
  const sz = m.n('size', 1)
  const w = Math.min(m.w * 0.98, m.w * (m.L ? landW : fw) * sz)
  const h = Math.min(m.h * 0.98, m.h * (m.L ? landH : fh) * sz)
  const cy = m.h * m.n('posY', 0.5)
  return { x: (m.w - w) / 2, y: Math.max(0, Math.min(m.h - h, cy - h / 2)), w, h }
}
function paper(m: M, e: NE): void {
  const id = m.s('paper', 'none')
  if (id && id !== 'none') drawNoteBg(e, id)
}
const items = (raw: string): string[] => raw.split(/[；;、\n]/).map((x) => x.trim()).filter(Boolean)
function pictsOf(m: M): Pict[] {
  const out: Pict[] = []
  for (const key of ['img', 'img2', 'img3']) {
    const k = m.s(key, '')
    const pic = k ? motionPicture(k) : null
    if (pic) out.push({ img: pic.image, iw: pic.width, ih: pic.height })
  }
  return out
}

const BGS: MotionAssetDef[] = NOTE_BG_DESIGNS.map((d) =>
  motion({
    id: `er2n-bg-${d.id}`,
    name: `${d.id} ${short(d.name)}`,
    cat: 'notebg',
    sec: 6,
    build: 0.3,
    exit: 0.2,
    exitMode: 'fade',
    note: `便利签·纸面背景：${explain(d.name)}。整屏铺满，纸面上一团柔光在慢慢走。`,
    params: [],
    draw: (m) => drawNoteBg(envOf(m), d.id)
  })
)

const TITLES: MotionAssetDef[] = NOTE_TITLE_DESIGNS.map((d) =>
  withSound(
    {
      id: `er2n-title-${d.id}`,
      name: `${d.id} ${short(d.name)}`,
      cat: 'notetitle',
      sec: 3,
      build: 0.8,
      exit: 0.3,
      exitMode: 'fade',
      note: `便利签·标题页：${explain(d.name)}。开场 / 换章节用。`,
      params: [P.text('text', '标题', '我是如何使用AI剪辑的'), P.text('note', '小字（栏目名 / 章节，可空）', '剪辑手记'), PAL, PAPER, POS_Y(0.5), SIZE],
      draw: (m) => {
        const e = envOf(m)
        paper(m, e)
        NOTE_TITLE_DESIGNS.find((x) => x.id === d.id)?.draw(e, { text: m.s('text'), note: m.s('note'), age: m.T, life: m.D, box: zoneOf(m, 0.9, 0.5, 0.7, 0.7), idx: 0 })
      }
    },
    [{ at: 0.02, sfx: 'whoosh-soft', gain: -14 }]
  )
)

const KWS: MotionAssetDef[] = NOTE_KW_DESIGNS.map((d) =>
  withSound(
    {
      id: `er2n-kw-${d.id}`,
      name: `${d.id} ${short(d.name)}`,
      cat: 'notekw',
      sec: 3,
      build: 0.6,
      exit: 0.3,
      exitMode: 'fade',
      note: `便利签·关键词：${explain(d.name)}。主词 2–8 个字，小字可空。`,
      params: [P.text('text', '主词', '结构先行'), P.text('note', '小字（可空）', '先定大纲再做包装'), PAL, PAPER, POS_Y(0.5), SIZE],
      draw: (m) => {
        const e = envOf(m)
        paper(m, e)
        d.draw(e, { text: m.s('text'), note: m.s('note'), age: m.T, life: m.D, box: zoneOf(m, 0.86, 0.36, 0.5, 0.56), idx: 0 })
      }
    },
    [{ at: 0.02, sfx: 'pop', gain: -13 }]
  )
)

/**
 * 画法里真的用到「补充小字」的笔记 / 流程 / 数据款（fxNoteInfo.ts 里读 s.note 的那几个；其余 25 款拖了没反应，2026-11-28 参数体检）
 */
const INFO_WITH_NOTE: ReadonlySet<string> = new Set(['n03', 'n05', 'n09', 'p08', 'p10', 'd01', 'd06', 'd07', 'd09'])

const info = (cat: 'notenote' | 'noteflow' | 'notedata', label: string, list: typeof NOTE_NOTE_DESIGNS, title: string, def: string): MotionAssetDef[] =>
  list.map((d) =>
    withSound(
      {
        id: `er2n-${cat.slice(4)}-${d.id}`,
        name: `${d.id} ${short(d.name)}`,
        cat,
        sec: 6,
        build: 1.8,
        exit: 0.3,
        exitMode: 'fade',
        note: `便利签·${label}：${explain(d.name)}。条目用；或、分隔${cat === 'notedata' ? '，每条写「名字=数值」' : ''}。`,
        params: [P.text('title', '标题（可空）', title), P.text('items', '条目（；分隔）', def), ...(INFO_WITH_NOTE.has(d.id) ? [P.text('note', '补充小字（可空）', '')] : []), PAL, PAPER, POS_Y(0.5), SIZE],
        draw: (m) => {
          const e = envOf(m)
          paper(m, e)
          d.draw(e, { title: m.s('title'), note: m.s('note'), items: items(m.s('items')), age: m.T, life: m.D, box: zoneOf(m, 0.9, 0.5, 0.7, 0.74), idx: 0 })
        }
      },
      [
        { at: 0.05, sfx: 'pop', gain: -15 },
        { at: 0.6, sfx: 'pop', gain: -16 }
      ]
    )
  )

const NOTES = info('notenote', '笔记', NOTE_NOTE_DESIGNS, '三条原则', '人定判断，机器做重复；先结构后细节；每一步都要可回退')
const FLOWS = info('noteflow', '流程', NOTE_FLOW_DESIGNS, '我的五步工作流', '转写；粗剪；结构；包装；精修')
const DATAS = info('notedata', '数据', NOTE_DATA_DESIGNS, '每步耗时（分钟）', '转写=2；粗剪=15；结构=5；包装=10；精修=15')

// Captions for media layouts without a built-in legend. Reserve room in
// the original box so multi-image collages and screen grabs never cover text.
function withCaption(e: NE, box: Box, text: string, age: number): Box {
  if (!text.trim()) return box
  const height = Math.min(box.h * 0.18, e.S * 0.072)
  hand(e.ctx, text, box.x + box.w / 2, box.y + box.h - height * 0.45, {
    align: 'center', size: height * 0.52, color: e.pal.ink, maxW: box.w * 0.95,
    maxLines: 1, k: prog(age, 0.45, 0.38)
  })
  return { ...box, h: box.h - height }
}

const MATS: MotionAssetDef[] = [...NOTE_MAT_DESIGNS, ...NOTE_MULTI_DESIGNS].map((d) =>
  withSound(
    {
      id: `er2n-mat-${d.id}`,
      name: `${d.id} ${short(d.name)}`,
      cat: 'notemat',
      sec: 4.5,
      build: 0.8,
      exit: 0.3,
      exitMode: 'fade',
      note: `便利签·素材：${explain(d.name)}。图片位默认收同时间轨道上的图片 / 视频（也可以直接选图）${d.id.startsWith('g') ? '，多张最多三张' : ''}。`,
      params: [P.image('img', '素材 1'), ...(d.id.startsWith('g') ? [P.image('img2', '素材 2'), P.image('img3', '素材 3')] : []), P.text('label', '说明（可空）', ''), PAL, PAPER, POS_Y(0.5), SIZE],
      draw: (m) => {
        const e = envOf(m)
        paper(m, e)
        const zone = zoneOf(m, 0.9, 0.5, 0.66, 0.74)
        const label = m.s('label')
        const box = d.id === 'm04' || d.id.startsWith('g') ? withCaption(e, zone, label, m.T) : zone
        d.draw(e, { picts: pictsOf(m), label, age: m.T, life: m.D, box, idx: 0 })
      }
    },
    [{ at: 0.02, sfx: 'swipe', gain: -12 }]
  )
)

const DOODLES: MotionAssetDef[] = NOTE_DOODLE_DESIGNS.map((d) =>
  motion({
    id: `er2n-doodle-${d.id}`,
    name: `${d.id} ${short(d.name)}`,
    cat: 'notedoodle',
    sec: 3,
    build: 0.6,
    exit: 0.25,
    exitMode: 'fade',
    note: `便利签·手绘装饰：${explain(d.name)}。放在内容外沿点缀，别压在字上。`,
    params: [PAL, P.num('posX', '横向位置（0 左 / 1 右）', 0.8, 0.05, 0.95, 0.01), POS_Y(0.2), SIZE],
    draw: (m) => {
      const e = envOf(m)
      d.draw(e, m.w * m.n('posX', 0.8), m.h * m.n('posY', 0.2), e.S * 0.12 * m.n('size', 1), Math.min(1, m.T / 0.6), m.t, 1)
    }
  })
)

/**
 * 自带配色的字幕款（s03 胶带条、s05 打字机黑标签、s07 白纸片、s08 / s10）：笔色、压在哪都不读（2026-11-28 参数体检 + 探针核对）。
 * s04 也不分画面 / 纸上。
 */
const SUB_FIXED: ReadonlySet<string> = new Set(['s03', 's05', 's07', 's08', 's10'])

const SUBS: MotionAssetDef[] = NOTE_SUB_DESIGNS.map((d) =>
  motion({
    id: `er2n-sub-${d.id}`,
    name: `${d.id} ${short(d.name)}`,
    cat: 'notesub',
    sec: 2.6,
    build: 0.4,
    exit: 0.14,
    exitMode: 'self',
    note: `便利签·字幕：${explain(d.name)}。一句话一条（填进「这一句」）。`,
    params: [
      P.text('text', '这一句', '剪辑的本质是判断'),
      ...(SUB_FIXED.has(d.id) || d.id === 's04' ? [] : [P.pick('over', '压在哪', 'video', [['video', '画面上（白字）'], ['paper', '纸上（墨色）']])]),
      // s01 压在画面上时是白字，笔色只在「纸上」时用
      ...(SUB_FIXED.has(d.id) ? [] : [d.id === 's01' || d.id === 's09' ? { ...PAL, when: [{ key: 'over', is: ['paper'] }] } : PAL]),
      POS_Y(0.86),
      SIZE
    ],
    draw: (m) => {
      const e = envOf(m)
      d.draw(e, { raw: m.s('text'), t: m.T, d: m.D, zone: zoneOf(m, 0.9, 0.1, 0.8, 0.12), over: m.s('over', 'video') === 'paper' ? 'paper' : 'video', idx: 0, size: e.S * 0.05 * m.n('size', 1) })
    }
  })
)

const MGS: MotionAssetDef[] = NOTE_NARR_DESIGNS.map((d) =>
  motion({
    id: `er2n-mg-${d.id}`,
    name: `${d.id} ${short(d.name)}`,
    cat: 'notemg',
    sec: 4,
    build: 0.3,
    exit: 0.3,
    exitMode: 'fade',
    note: `便利签·句子版式：${explain(d.name)}。没有真人时，两段 B-roll 之间把这一句写在纸中间。`,
    params: [P.text('text', '这一句', '剪辑的本质是判断'), PAL, PAPER, POS_Y(0.5), SIZE],
    draw: (m) => {
      const e = envOf(m)
      paper(m, e)
      d.draw(e, zoneOf(m, 0.86, 0.46, 0.8, 0.66), m.t, m.s('text'), Math.min(1, m.T / Math.max(0.5, m.D * 0.8)), 0)
    }
  })
)
const DEMOS: MotionAssetDef[] = NOTE_DEMO_DESIGNS.map((d) =>
  withSound(
    {
      id: `er2n-anim-${d.id}`,
      name: `${d.id} ${short(d.name)}`,
      cat: 'noteanim',
      sec: 6,
      build: 2.5,
      exit: 0.3,
      exitMode: 'fade',
      note: `便利签·MG 演示：${explain(d.name)}。条目用；分隔。`,
      params: [
        P.text('title', '标题 / 主文字（可空）', ''),
        ...(NOTE_DEMO_NO_ITEMS.has(d.id) ? [] : [P.text('items', '条目（；分隔，可空 = 用演示自带的）', '')]),
        ...(NOTE_DEMO_NO_NOTE.has(d.id) ? [] : [P.text('note', '补充小字（可空）', '')]),
        P.image('img', '画面（可空）'),
        PAL,
        PAPER,
        POS_Y(0.5),
        SIZE
      ],
      draw: (m) => {
        const e = envOf(m)
        paper(m, e)
        d.draw(e, { title: m.s('title'), note: m.s('note'), items: items(m.s('items')), age: m.T, life: m.D, box: zoneOf(m, 0.9, 0.5, 0.8, 0.78), idx: 0, picts: pictsOf(m) })
      }
    },
    [{ at: 0.05, sfx: 'whoosh-soft', gain: -16 }]
  )
)
const RECS: MotionAssetDef[] = NOTE_REC_DESIGNS.map((d) =>
  withSound(
    {
      id: `er2n-rec-${d.id}`,
      name: `${d.id} ${short(d.name)}`,
      cat: 'noterec',
      sec: 6,
      build: 0.6,
      exit: 0.3,
      exitMode: 'fade',
      note: `便利签·软件录屏：${explain(d.name)}。录屏位默认收同时间轨道上的视频（record_screen 录的软件录屏最合适）。`,
      params: [P.image('img', '录屏'), P.image('img2', '录屏 2（双窗用，可空）'), P.text('label', '说明（可空）', ''), P.text('title', '重点标签（可空）', ''), PAL, PAPER, POS_Y(0.5), SIZE],
      draw: (m) => {
        const e = envOf(m)
        paper(m, e)
        const zone = zoneOf(m, 0.92, 0.5, 0.8, 0.78)
        const label = m.s('label'), title = m.s('title')
        const caption = d.id === 'r07' ? title : d.id === 'r05' || d.id === 'r06' ? label : ''
        const box = withCaption(e, zone, caption, m.T)
        d.draw(e, { picts: pictsOf(m), label, title, age: m.T, life: m.D, box, idx: 0 })
      }
    },
    [{ at: 0.02, sfx: 'swipe', gain: -14 }]
  )
)

export const NOTE_MOTIONS: MotionAssetDef[] = [...BGS, ...TITLES, ...KWS, ...NOTES, ...FLOWS, ...DATAS, ...DEMOS, ...RECS, ...MATS, ...DOODLES, ...SUBS, ...MGS]
