import { PALETTES, palOf } from '../fxCleanKit'
import { drawCleanStory, storyItems } from '../fxCleanStories'
import { NOTE_DEMO_DESIGNS, NOTE_DEMO_NO_ITEMS, NOTE_DEMO_NO_NOTE } from '../fxNoteDemo'
import type { MotionAssetDef } from '../motion'
import { motion, P } from './kit'

const CARDS = [
  { id: 'c01', name: '要点卡', items: '确定目标；列出步骤；回看结果' },
  { id: 'c02', name: '双栏对照卡', items: '手动整理；自动粗剪' },
  { id: 'c03', name: '指标卡', items: '原素材=30 分钟；成片=10 分钟' }
]

function entry(id: string, name: string, items: string, cat: 'cleanmg' | 'cleancard'): MotionAssetDef {
  return motion({
    id: `er2s1-${id}`, name, cat, sec: 6, build: 2.5, exit: 0.3, exitMode: 'fade',
    note: '规整律动零件。条目用分号分隔。指标卡可用「名称=数值」。',
    params: [
      P.text('title', '标题', cat === 'cleancard' ? name : ''),
      ...(NOTE_DEMO_NO_NOTE.has(id) ? [] : [P.text('note', '补充说明', '')]),
      ...(NOTE_DEMO_NO_ITEMS.has(id) ? [] : [P.text('items', '条目', items)]),
      P.pick('palette', '配色', 'mist', PALETTES.map((p) => [p.id, p.name]))
    ],
    draw: (m) => {
      const pal = palOf(m.s('palette', 'mist'))
      drawCleanStory(
        { ctx: m.c, W: m.w, H: m.h, S: Math.min(m.w, m.h), land: m.L, t: m.t, dur: m.D, pal, energy: 1 },
        id,
        {
          title: m.s('title'), note: m.s('note'), items: storyItems(m.s('items')), age: m.T, life: m.D,
          box: { x: m.w * 0.08, y: m.h * 0.13, w: m.w * 0.84, h: m.h * 0.7 }
        }
      )
    }
  })
}

export const CLEAN_STORY_MOTIONS: MotionAssetDef[] = [
  ...NOTE_DEMO_DESIGNS.map((d) => entry(d.id, d.name.split('｜')[0] ?? d.name, '', 'cleanmg')),
  ...CARDS.map((d) => entry(d.id, d.name, d.items, 'cleancard'))
]
