import { GLASS_MG } from './editorR1GlassMg'

export const GLASS_GROUPS = {
  card: { label: '玻璃卡片', kind: 'motion', sec: 3.3, use: '章节、观点、概念或一句结论' },
  stack: { label: '玻璃叠卡', kind: 'motion', sec: 3.8, use: '证据分层、步骤、对话、并列观点' },
  wire: { label: '线框入场', kind: 'motion', sec: 2.6, use: '转折、定位、引出一个短标题' },
  mg: { label: 'MG 讲解', kind: 'motion', sec: 4.3, use: '流程、数据图表、关系示意和界面演示' },
  tools: { label: '工具矩阵', kind: 'motion', sec: 3.8, use: '真实工具名、流程阶段或功能清单' },
  frost: { label: '实景磨砂', kind: 'effect', sec: 3.3, use: '局部磨砂取样、标题与工作台面板' },
  media: { label: '景深素材', kind: 'effect', sec: 4.2, use: '图片或视频举证，支持人物挡住卡片' },
  compare: { label: '玻璃对照', kind: 'effect', sec: 4.5, use: '两份素材 A/B、前后或时长对比' },
  focus: { label: '柔焦字场', kind: 'effect', sec: 2.7, use: '开场钩子、关键词、品牌或章节切换' }
} as const

export type GlassGroup = keyof typeof GLASS_GROUPS

const labels: Record<GlassGroup, readonly string[]> = {
  card: ['冰蓝章节', '香槟横幅', '石板注解', '紫夜关键词', '薄荷观点', '琥珀数字',
    '玻璃引语', '双栏释义', '页签卡', '胶囊脚注', '图标标题', '焦点卡',
    '时间标记', '数据线卡', '顶栏通告', '双语海报', '空心编号', '窄幅人名条', '亮边总结', '银灰摘要'],
  stack: ['纵深三叠', '斜向卡扇', '上阶梯', '下阶梯', '左右副页', '背衬相框',
    '玻璃抽屉', '档案页签', '错层四页', '对向双页', '低位影印', '通知叠层',
    '折角层叠', '胶片偏移', '双色便签', '双层底座', '透视档案',
    '词条卡簇', '轮廓回声', '双侧证据'],
  wire: ['周边描线', '反向轮廓', '双半边对接', '中点向外', '四角锁定',
    '上下扫描', '左右擦入', '横竖十字', '取景刻度', '网格定位',
    '对角汇合', '多框递进', '虚线定位', '四边依次', '左右合门',
    '电路引线', '圆弧收口', '竖向光栅', '扩张方框', '线框锁定加星'],
  tools: ['三工具横排', '双工具同列', '四格功能区', '主工具加双卡', '四步流程',
    '工具抽屉', '三列错阶', '标题加两项', '六键面板', '纵向三步',
    '主卡和右列', '两组对照', '进度台阶', '单排功能键', '中心加双翼',
    '竖向导航', '主工具加三项', '边缘分屏', '六项清单', '三步控制台'],
  mg: GLASS_MG.map((item) => item.label),
  frost: ['悬浮剪辑台', '竖版磨砂窗口', '灰雾注释', '侧边观察窗', '顶端面板',
    '宽幅控制台', '磨砂角标', '双语毛玻璃', '双窗精读', '长条时间轴',
    '暖雾指标', '静音监视器', '玻璃状态栏', '冷雾竖条', '母版加侧栏',
    '网格检查器', '底部注解板', '右上工具台', '亮边步骤板', '信息玻璃墙'],
  media: ['人物压竖卡', '线框开图', '双窗递进', '悬浮相片',
    '宽幅素材台', '人物压叠卡', '双层证据', '相片加脚注', '展开录像窗', '斜角静帧',
    '横向双卡', '光边叠放', '取景框裁切', '侧栏证据', '竖幅海报',
    '翻叠照片', '双窗上移', '素材仪表台', '景深梯台', '双角取景'],
  compare: ['双卡 A/B', '渐亮对照', '上下对照', '擦线揭晓', '双窗取景',
    '左大右小', '右大左小', '时间账单', '先 A 后 B', '中线锁定',
    '双卡向心', '侧栏对照', '斜列对照', '对角窗', '大图对小图',
    '滑片切换', '平分胶片', '交替取证', '窄边图注', '双栏工作台'],
  focus: ['柔焦主标题', '暗场品牌字', '三行片名', '星芒标题', '线下升字',
    '冷光开篇', '暖雾引语', '字距收拢', '竖排聚焦', '暗角章节',
    '中心光晕', '柔雾数字', '侧向大字', '中缝开字', '朦胧复影',
    '细线小标题', '上下双词', '银幕定格', '呼吸字场', '留白结论']
}

export const GLASS_PRESETS = (Object.keys(GLASS_GROUPS) as GlassGroup[]).flatMap((group) =>
  labels[group].map((label, index) => {
    const code = String(index + 1).padStart(2, '0')
    return {
      group, index, code, label,
      id: `${GLASS_GROUPS[group].kind === 'effect' ? 'fx-' : ''}er1-s8-${group}-${code}`,
      name: `${GLASS_GROUPS[group].label} · ${label}`
    }
  })
)

export type GlassPreset = (typeof GLASS_PRESETS)[number]

export function glassHasItems(preset: GlassPreset): boolean {
  return ['stack', 'tools', 'media', 'compare', 'mg'].includes(preset.group) ||
    (preset.group === 'frost' && [0, 5, 14, 15, 17, 19].includes(preset.index))
}

export function glassMediaSlots(preset: GlassPreset): number {
  if (preset.group === 'compare') return 2
  if (preset.group === 'media') return [2, 5, 6, 10, 11, 15, 16, 18, 19].includes(preset.index) ? 2 : 1
  return 0
}
