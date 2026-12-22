import { FINANCE_CARDS } from '@kb/project-schema'
import type { MotionAssetDef } from '../motion'
import { financeAccent, financeCard, financeStage, FINANCE_PALETTES } from '../financeReelsScene'
import { motion, P } from './kit'

const categories = { 走势: 'finmarket', 组合: 'finportfolio', 经营: 'finbusiness', 风险: 'finrisk' } as const
export const FINANCE_MOTIONS: MotionAssetDef[] = FINANCE_CARDS.map((card) =>
  motion({
    id: 'er2-finance-' + card[0],
    name: card[1],
    cat: categories[card[3]],
    sec: 4.5,
    build: 1.4,
    exit: 0.24,
    note:
      '独立金融卡片，标签和数值随参数重绘。' +
      (card[0] === 'candles'
        ? '每项依次填开盘、最高、最低、收盘。'
        : card[0] === 'quadrant'
          ? '每项填风险,收益。'
          : card[0] === 'ranges'
            ? '每项填下限,上限。'
            : '多项数据用分号分隔。'),
    params: [
      P.text('title', '标题', card[1]),
      P.text('series', '数据', card[4]),
      P.text('source', '数据来源', ''),
      P.pick('palette', '金属色', 'mint', FINANCE_PALETTES),
      P.flag('backdrop', '显示立体影棚', false),
      P.num('size', '卡片尺寸', 0.84, 0.2, 0.96, 0.01),
      P.num('posX', '水平位置', 0.5, 0, 1, 0.01),
      P.num('posY', '垂直位置', 0.48, 0, 1, 0.01)
    ],
    draw: (m) => {
      const accent = financeAccent(m.s('palette'))
      if (m.b('backdrop')) financeStage(m.c, m.w, m.h, m.t, accent)
      const size = m.n('size', 0.84),
        w = Math.min(m.w, m.h * 1.6) * size,
        h = Math.min(m.h, m.w * 0.99) * size
      financeCard(
        m.c,
        card,
        { title: m.s('title', card[1]), series: m.s('series', card[4]), source: m.s('source') },
        {
          x: m.w * m.n('posX', 0.5) - w / 2,
          y: m.h * m.n('posY', 0.48) - h / 2,
          w,
          h
        },
        m.T,
        accent
      )
    }
  })
)
