export const AI_DEPTH_LAYERS = [
  { id: 'energy', name: '能源', english: 'ENERGY', note: '为运算持续供电', detail: '电力、配电与效率' },
  { id: 'chips', name: '芯片', english: 'CHIPS', note: '把电力转成计算', detail: '并行计算、高带宽内存与互连' },
  { id: 'infra', name: '基础设施', english: 'INFRASTRUCTURE', note: '让芯片协同工作', detail: '机房、网络、供电与冷却' },
  { id: 'models', name: '模型', english: 'MODELS', note: '学习规律，处理输入', detail: '识别、理解与生成' },
  { id: 'apps', name: '应用', english: 'APPLICATIONS', note: '把能力接到真实任务', detail: '从字幕识别到辅助编辑' }
] as const

export type AiDepthDiagram = (typeof AI_DEPTH_LAYERS)[number]['id']

export const AI_DEPTH_CARDS = [
  { id: 'overview', name: '五层爆炸图', title: 'AI 为什么有五层？', note: '从电力到应用，沿依赖关系拆开看', mode: 'tower' },
  ...AI_DEPTH_LAYERS.map((layer) => ({
    id: layer.id, name: layer.name + '剖面', title: layer.name, note: layer.note, mode: layer.id
  })),
  { id: 'compare', name: '双卡对照', title: '模型与应用', note: '模型提供能力|应用定义任务', mode: 'duo' },
  { id: 'chain', name: '依赖接力', title: '应用依赖底层能力', note: '信号沿五层向上传递', mode: 'chain' },
  { id: 'case', name: '应用拆卡', title: '自动字幕如何产生？', note: '语音识别|文字校对|输出字幕', mode: 'case' },
  { id: 'recap', name: '五层归位', title: '从电力到应用', note: '五层协同，才形成实际服务', mode: 'recap' },
  { id: 'brief', name: '技术要点', title: '一个技术要点', note: '用一句话把概念说清楚', mode: 'brief' },
  { id: 'evidence', name: '事实引注', title: 'AI 的五层结构', note: '资料：NVIDIA · AI Is a 5-Layer Cake', mode: 'evidence' }
] as const

export type AiDepthCard = (typeof AI_DEPTH_CARDS)[number]

export const AI_DEPTH_EFFECTS = [
  { id: 'studio', name: '冰蓝演示台', sec: 5 },
  { id: 'wings', name: '人像与空间展台', sec: 4.5 },
  { id: 'stack', name: '五层结构接管', sec: 4.5 },
  { id: 'pulse', name: '能量脉冲过场', sec: 1.5 }
] as const
