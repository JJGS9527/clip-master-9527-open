/**
 * 卡片式口播的「题材模板」：科普 / 时政 / 讲解 / 口播 / 美妆 / 穿搭 / 财经 / 数码 / 美食。
 * 一套模板 = 配色 + 纹理 + 字体 + 小标题的措辞和样式 + 每种内容优先轮的版式（talkCardLayout.ts 的 pickTemplates 用）。
 * 纯数据，不碰画布：画法（splitTalkCard.ts）、对话工具（talkCardTools.ts）、自检脚本共用。
 *
 * 版式只写竖屏那一套；横屏 / 方形按 ORIENT_MAP 换成对应的横屏版式（见 topicRing）。
 */
import type { Orient, TalkCardKind } from './talkCardLayout'

export type TalkTopicKey = 'talk' | 'science' | 'news' | 'explain' | 'beauty' | 'fashion' | 'finance' | 'tech' | 'food'

/**
 * 小标题样式：line 字 + 强调色短下划线 + 整行细线（默认）；block 强调色实心方块 + 粗字（新闻 / 财经）；
 * tag 字放在浅色胶囊里（美妆 / 穿搭 / 美食）；dot 强调色圆点 + 字 + 虚线（科普 / 数码）
 */
export type TalkLabelStyle = 'line' | 'block' | 'tag' | 'dot'

export type TalkTopic = {
  key: TalkTopicKey
  name: string
  /** 一句话：适合什么、长什么样（技能正文 / 工具结果里用） */
  desc: string
  theme: string
  texture: string
  font: string
  labelStyle: TalkLabelStyle
  /** 中文小标题（键 = 内容种类 / 演示动画种类；不写的用通用的） */
  labels: Readonly<Record<string, string>>
  /** 单格内容优先轮的竖屏版式（不写的种类用通用轮换） */
  rotation: Readonly<Partial<Record<TalkCardKind, readonly string[]>>>
  /** 两格内容（主内容 + 标题 / 第二格）优先用的竖屏版式 */
  two: readonly string[]
}

/** 通用中文小标题（题材模板没写的种类用它） */
export const TALK_LABELS_ZH: Readonly<Record<string, string>> = {
  sentence: '重点',
  keywords: '关键词',
  list: '要点',
  media: '',
  mg: '',
  quote: '金句',
  steps: '步骤',
  checklist: '清单',
  compare: '对比',
  counter: '',
  bars: '',
  timeline: '时间线',
  term: '名词解释',
  headline: '',
  swatch: '色号',
  tags: '单品',
  rating: '评分',
  ring: '',
  formula: '公式'
}

export const TALK_LABELS_EN: Readonly<Record<string, string>> = {
  sentence: 'KEY POINT',
  keywords: 'KEY WORDS',
  list: 'NOTES',
  media: '',
  mg: '',
  quote: 'QUOTE',
  steps: 'STEPS',
  checklist: 'CHECKLIST',
  compare: 'COMPARE',
  counter: '',
  bars: '',
  timeline: 'TIMELINE',
  term: 'DEFINITION',
  headline: '',
  swatch: 'SHADES',
  tags: 'ITEMS',
  rating: 'RATING',
  ring: '',
  formula: 'FORMULA'
}

export const TALK_TOPICS: Readonly<Record<TalkTopicKey, TalkTopic>> = {
  talk: {
    key: 'talk',
    name: '口播',
    desc: '通用口播：奶油米纸纹底，重点句 / 关键词 / 清单轮着换，人像窗口跟着挪',
    theme: 'cream',
    texture: 'paper',
    font: 'sans',
    labelStyle: 'line',
    labels: {},
    rotation: {},
    two: ['p-sandwich', 'p-badge', 'p-duo', 'p-news']
  },
  science: {
    key: 'science',
    name: '科普',
    desc: '科普：浅蓝方格纸底、蓝色强调，名词解释 / 原理步骤 / 百分比环 / 发展史时间线，头像标题栏配大图讲原理',
    theme: 'lab',
    texture: 'grid',
    font: 'sans',
    labelStyle: 'dot',
    labels: { sentence: '知识点', list: '要点', steps: '原理', timeline: '发展史', term: '名词解释', ring: '占比', bars: '数据', quote: '一句话总结', compare: '对比' },
    rotation: {
      sentence: ['p-top-circle', 'p-corner-left', 'p-bottom-wide'],
      media: ['p-corner', 'p-corner-left', 'p-top-wide', 'p-bottom-circle'],
      mg: ['p-corner-left', 'p-top-circle', 'p-corner', 'p-bottom-wide'],
      list: ['p-side', 'p-top-circle', 'p-corner-left']
    },
    two: ['p-badge', 'p-sandwich', 'p-duo']
  },
  news: {
    key: 'news',
    name: '时政',
    desc: '时政 / 新闻解读：报纸白底、正红强调、宋体标题，新闻播报版式（上面现场画面、下面主播 + 标题）、新闻标题卡、事件时间线、数据',
    theme: 'press',
    texture: 'paper',
    font: 'serif',
    labelStyle: 'block',
    labels: { sentence: '要闻', keywords: '关键词', list: '要点', quote: '观点', steps: '进程', timeline: '时间线', term: '背景', headline: '新闻', counter: '数据', bars: '数据', ring: '占比', compare: '对比' },
    rotation: {
      sentence: ['p-top-wide', 'p-bottom-wide', 'p-top-circle'],
      media: ['p-top-wide', 'p-corner', 'p-bottom-wide'],
      mg: ['p-corner', 'p-top-wide', 'p-corner-left', 'p-bottom-wide'],
      list: ['p-top-wide', 'p-side', 'p-bottom-wide']
    },
    two: ['p-news', 'p-badge', 'p-sandwich']
  },
  explain: {
    key: 'explain',
    name: '讲解',
    desc: '讲解 / 教程：墨绿黑板底、粉笔黄强调、手写感字体，步骤流程 / 对比 / 公式 / 清单，头像标题栏 + 大格讲步骤',
    theme: 'chalk',
    texture: 'felt',
    font: 'marker',
    labelStyle: 'line',
    labels: { sentence: '重点', list: '要点', steps: '步骤', quote: '结论', compare: '对比', term: '概念', timeline: '脉络', formula: '公式', headline: '问题' },
    rotation: {
      sentence: ['p-top-circle', 'p-bottom-circle', 'p-corner-left'],
      mg: ['p-corner-left', 'p-corner', 'p-top-circle', 'p-bottom-wide'],
      list: ['p-side', 'p-top-circle', 'p-corner-left'],
      media: ['p-corner-left', 'p-corner', 'p-top-wide']
    },
    two: ['p-badge', 'p-duo', 'p-sandwich']
  },
  beauty: {
    key: 'beauty',
    name: '美妆',
    desc: '美妆 / 护肤：豆沙粉亚麻底、玫瑰色强调、圆润字体，色号色卡 / 上妆步骤 / 测评打分 / 单品价签，双格放上妆前后或产品',
    theme: 'rose',
    texture: 'linen',
    font: 'douyin',
    labelStyle: 'tag',
    labels: { sentence: '重点', list: '小贴士', steps: '上妆步骤', swatch: '色号', tags: '单品', rating: '测评', term: '成分', compare: '对比', quote: '一句话', formula: '公式' },
    rotation: {
      sentence: ['p-top-circle', 'p-bottom-wide', 'p-top-wide'],
      media: ['p-bottom-circle', 'p-corner', 'p-corner-left', 'p-top-wide'],
      mg: ['p-top-circle', 'p-corner', 'p-bottom-circle', 'p-corner-left'],
      list: ['p-side', 'p-top-circle', 'p-bottom-wide']
    },
    two: ['p-duo', 'p-sandwich', 'p-badge']
  },
  fashion: {
    key: 'fashion',
    name: '穿搭',
    desc: '穿搭：驼色石膏墙底、宋体杂志感，全身竖窗（人站着整个露出来）+ 单品价签 / 搭配公式 / 配色，多图格放单品或几套搭配',
    theme: 'camel',
    texture: 'plaster',
    font: 'serif',
    labelStyle: 'tag',
    labels: { sentence: '穿搭重点', keywords: '风格', list: '要点', tags: '单品', formula: '搭配公式', swatch: '配色', rating: '评分', compare: '对比', steps: '步骤', quote: '一句话' },
    rotation: {
      sentence: ['p-tall-left', 'p-tall-right', 'p-top-wide'],
      keywords: ['p-tall-right', 'p-tall-left', 'p-bottom-wide'],
      list: ['p-tall-left', 'p-tall-right'],
      media: ['p-tall-right', 'p-tall-left', 'p-corner'],
      mg: ['p-tall-left', 'p-tall-right', 'p-corner']
    },
    two: ['p-duo', 'p-news', 'p-badge']
  },
  finance: {
    key: 'finance',
    name: '财经',
    desc: '财经：冷灰白底、藏青字、金色强调，数字滚动 / 柱状图 / 百分比环 / 走势时间线，新闻播报版式放行情画面',
    theme: 'ledger',
    texture: 'paper',
    font: 'sans',
    labelStyle: 'block',
    labels: { sentence: '重点', list: '要点', quote: '结论', steps: '流程', timeline: '走势', term: '名词', headline: '消息', ring: '占比', bars: '数据', counter: '数据', tags: '价格', rating: '评级', compare: '对比' },
    rotation: {
      sentence: ['p-top-circle', 'p-bottom-wide', 'p-corner-left'],
      mg: ['p-corner', 'p-top-circle', 'p-corner-left', 'p-bottom-wide'],
      media: ['p-top-wide', 'p-corner', 'p-bottom-wide']
    },
    two: ['p-badge', 'p-news', 'p-sandwich']
  },
  tech: {
    key: 'tech',
    name: '数码',
    desc: '数码测评：深色底、青色强调，参数清单 / 跑分柱状图 / 评分 / 价签 / 对比，双格放两台设备',
    theme: 'cyber',
    texture: 'grain',
    font: 'sans',
    labelStyle: 'dot',
    labels: { sentence: '重点', keywords: '卖点', list: '参数', quote: '结论', bars: '跑分', rating: '评分', tags: '价格', compare: '对比', term: '名词', timeline: '迭代', steps: '步骤' },
    rotation: {
      media: ['p-corner', 'p-top-wide', 'p-corner-left'],
      mg: ['p-corner-left', 'p-corner', 'p-top-circle'],
      list: ['p-side', 'p-top-circle', 'p-corner-left']
    },
    two: ['p-duo', 'p-badge', 'p-news']
  },
  food: {
    key: 'food',
    name: '美食',
    desc: '美食探店 / 做菜：黄油色牛皮纸底、橙色强调、可爱字体，食材清单 / 做法步骤 / 配方公式 / 评分 / 价签，多图格放菜品',
    theme: 'butter',
    texture: 'kraft',
    font: 'kuaile',
    labelStyle: 'tag',
    labels: { sentence: '重点', keywords: '口味', list: '食材', steps: '做法', checklist: '准备', tags: '价格', rating: '评分', formula: '配方', quote: '一句话', timeline: '时间' },
    rotation: {
      media: ['p-bottom-circle', 'p-corner', 'p-corner-left'],
      list: ['p-side', 'p-tall-left', 'p-top-circle'],
      mg: ['p-corner', 'p-top-circle', 'p-corner-left']
    },
    two: ['p-duo', 'p-badge', 'p-sandwich']
  }
}

export const TALK_TOPIC_KEYS = Object.keys(TALK_TOPICS) as TalkTopicKey[]

export const TALK_TOPIC_OPTIONS: Array<[string, string]> = TALK_TOPIC_KEYS.map((k) => [k, TALK_TOPICS[k].name])

export function talkTopic(key: unknown): TalkTopic {
  return typeof key === 'string' && key in TALK_TOPICS ? TALK_TOPICS[key as TalkTopicKey] : TALK_TOPICS.talk
}

/** 小标题：这一套模板里这种内容叫什么（en = 英文小字） */
export function topicLabel(topic: TalkTopic, key: string, lang: 'zh' | 'en'): string {
  if (lang === 'en') return TALK_LABELS_EN[key] ?? ''
  return topic.labels[key] ?? TALK_LABELS_ZH[key] ?? ''
}

/** 某个朝向下这一套模板优先轮的版式（竖屏原样；横屏按对应表换，去重）；没写就 null（用通用轮换） */
export function topicRing(topic: TalkTopic, kind: TalkCardKind | 'two', orient: Orient, orientMap: Readonly<Record<string, string>>): string[] | null {
  const list = kind === 'two' ? topic.two : topic.rotation[kind]
  if (!list?.length) return null
  if (orient === 'portrait') return [...list]
  const out: string[] = []
  for (const id of list) {
    const m = orientMap[id]
    if (m && !out.includes(m)) out.push(m)
  }
  return out.length ? out : null
}
