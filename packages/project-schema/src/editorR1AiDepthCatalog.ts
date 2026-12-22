/**
 * 简约演示 风格 9「蓝阶实验室」的组件表（3D 倾斜卡片、淡蓝 + 白、AI 科普）。
 *
 * 10 类、每类 20 款：动效 6 类（立体标题卡 / 层叠结构 / 倾斜对照 / 依赖接力 / 立体数据 / 技术图解），
 * 视频效果 4 类（冰蓝演示台 / 人像展台 / 立体素材卡 / 蓝光过场）。
 * 引擎（preview-engine 的 fxAd*.ts）按 index 画每一款；编排工具（editorR1AiDepthStyle.ts）按这张表校验 plan。
 * id：动效 er1-s9-<类>-NN，视频效果 fx-er1-s9-<类>-NN。最早的 16 款（er1-s9-overview…、fx-er1-s9-studio…）另在 editorR1AiDepth.ts。
 */

export const AD_GROUPS = {
  title: { label: '立体标题卡', kind: 'motion', sec: 3.6, use: '开场问题、章节、概念名、一句结论' },
  layer: { label: '层叠结构', kind: 'motion', sec: 5, use: '自下而上的分层结构（五层蛋糕、技术栈），条目从底层写起' },
  compare: { label: '倾斜对照', kind: 'motion', sec: 4.4, use: '两三个概念的对照、前后变化、误区与正解' },
  flow: { label: '依赖接力', kind: 'motion', sec: 4.8, use: '流程、依赖链、数据流向、循环' },
  data: { label: '立体数据', kind: 'motion', sec: 4.4, use: '有出处的数字、占比、增长、排行' },
  diagram: { label: '技术图解', kind: 'motion', sec: 4.4, use: '解释一个技术名词：芯片、内存、注意力、推理…' },
  stage: { label: '冰蓝演示台', kind: 'effect', sec: 6, use: '整段底板：纯配音 / 没有真人时铺满画面' },
  host: { label: '人像展台', kind: 'effect', sec: 5, use: '把口播画面装进一张倾斜立体卡，放在演示台上' },
  media: { label: '立体素材卡', kind: 'effect', sec: 4.6, use: '图片 / 视频素材装进倾斜立体卡举证' },
  trans: { label: '蓝光过场', kind: 'effect', sec: 1, use: '换章节、换话题时的短过场' }
} as const

export type AdGroup = keyof typeof AD_GROUPS

type Spec = {
  label: string
  /** 条目数量范围（items 用 | 分隔）；不写 = 这款不用条目 */
  items?: readonly [number, number]
  /** 条目要写「名称:数值」 */
  numeric?: boolean
  /** 数值是 0–100 的百分比 */
  percent?: boolean
  /** 素材位数量（立体素材卡） */
  slots?: number
}

const n = (label: string, items?: readonly [number, number], extra: Omit<Spec, 'label' | 'items'> = {}): Spec => ({ label, ...(items ? { items } : {}), ...extra })
const num = (label: string, items: readonly [number, number], percent = false): Spec => ({ label, items, numeric: true, ...(percent ? { percent } : {}) })
const media = (label: string, slots: number): Spec => ({ label, slots })

const SPECS: Record<AdGroup, Spec[]> = {
  title: [
    n('右倾主标题'), n('左倾主标题'), n('俯视标题台'), n('仰角大字'), n('章节编号'),
    n('问题卡'), n('引语卡'), n('术语释义'), n('中英双语'), n('标签行', [1, 4]),
    n('大号数字'), n('图标标题'), n('双色分层'), n('窄条横幅'), n('竖版立卡'),
    n('角标注释'), n('网格底纹'), n('扫描光带'), n('悬浮厚卡'), n('层号徽章')
  ],
  layer: [
    n('五层塔', [3, 6]), n('爆炸分层', [3, 6]), n('阶梯上升', [3, 6]), n('横向书架', [3, 6]), n('金字塔', [3, 6]),
    n('倒金字塔', [3, 6]), n('扇形展开', [3, 6]), n('环形转台', [3, 6]), n('侧视蛋糕', [3, 6]), n('厚片蛋糕', [3, 6]),
    n('错层叠放', [3, 6]), n('嵌套框', [3, 6]), n('逐层高亮', [3, 6]), n('脉冲上行', [3, 6]), n('左注释塔', [3, 6]),
    n('右注释塔', [3, 6]), n('悬浮分离', [3, 6]), n('合拢归位', [3, 6]), n('抽出一层', [3, 6]), n('双列分层', [4, 6])
  ],
  compare: [
    n('相向倾斜', [2, 2]), n('前后纵深', [2, 2]), n('上下对照', [2, 2]), n('翻面揭晓', [2, 2]), n('天平倾斜', [2, 2]),
    n('一小一大', [2, 2]), n('前后变化', [2, 2]), n('三方并列', [3, 3]), n('箭头递进', [2, 2]), n('对开书页', [2, 2]),
    n('对角错位', [2, 2]), n('压叠双卡', [2, 2]), n('误区正解', [2, 2]), n('同台并列', [2, 3]), n('双立柱', [2, 2]),
    n('中线分割', [2, 2]), n('互换位置', [2, 2]), n('轮流聚光', [2, 3]), n('三级阶梯', [3, 3]), n('环绕对照', [2, 3])
  ],
  flow: [
    n('横向接力', [3, 5]), n('斜向阶梯', [3, 5]), n('之字流程', [4, 6]), n('纵向流程', [3, 5]), n('闭环循环', [3, 6]),
    n('汇聚中心', [3, 6]), n('分支扇出', [3, 5]), n('时间轴', [3, 6]), n('传送带', [3, 6]), n('编号踏板', [3, 5]),
    n('轨道环绕', [3, 6]), n('双线并行', [4, 6]), n('漏斗收束', [3, 5]), n('依次点亮', [3, 5]), n('光束串联', [3, 5]),
    n('层层递进', [3, 5]), n('弧形排布', [3, 5]), n('网格节点', [4, 6]), n('信号上行', [3, 6]), n('首尾呼应', [3, 5])
  ],
  data: [
    num('大数字卡', [1, 1]), num('立体柱状', [2, 6]), num('横条对比', [2, 6]), num('环形进度', [1, 1], true), num('趋势折线', [3, 8]),
    num('双数对照', [2, 2]), num('排行台阶', [2, 5]), num('占比方块', [1, 1], true), num('仪表盘', [1, 1], true), num('指标四宫格', [2, 4]),
    num('堆叠条', [2, 5]), num('面积趋势', [3, 8]), num('增长箭头', [1, 1]), num('翻牌计数', [1, 1]), num('气泡大小', [2, 5]),
    num('环形占比', [2, 5]), num('数值清单', [2, 6]), num('雷达图', [3, 6], true), num('柱线组合', [3, 6]), num('时间数值', [3, 6])
  ],
  diagram: [
    n('电力供应'), n('GPU 芯片'), n('高带宽内存'), n('机柜集群'), n('高速互连'),
    n('液冷散热'), n('神经网络'), n('注意力机制'), n('Token 流'), n('向量空间'),
    n('训练曲线'), n('推理请求'), n('提示词'), n('数据集'), n('智能体循环'),
    n('多模态'), n('AI 工厂'), n('应用界面'), n('机器人'), n('开源模型')
  ],
  stage: [
    n('冰蓝透视地台'), n('光栅天际线'), n('柔光聚台'), n('六边形地砖'), n('电路走线'),
    n('点阵墙'), n('斜向光束'), n('漂浮方块'), n('地平线辉光'), n('玻璃隔板墙'),
    n('等距网格'), n('等高线'), n('上升微粒'), n('柔焦光斑'), n('宽幅色带'),
    n('同心光环'), n('层叠台阶'), n('网格波浪'), n('极光渐变'), n('蓝图纸')
  ],
  host: [
    n('右倾人像卡'), n('左倾人像卡'), n('正面大卡'), n('右下小窗'), n('竖幅立卡'),
    n('俯角展台'), n('底座人像'), n('人像加标题牌'), n('人像加层塔'), n('翻转入场'),
    n('推近转正'), n('侧卡加说明'), n('厚边人像'), n('悬浮摆动'), n('分屏双卡'),
    n('纵深回声'), n('宽银幕卡'), n('左下小窗'), n('顶部横卡'), n('光环人像')
  ],
  media: [
    media('右倾单卡', 1), media('左倾单卡', 1), media('正视大卡', 1), media('双卡对开', 2), media('三卡扇形', 3),
    media('叠卡堆', 2), media('显示器框', 1), media('手机竖卡', 1), media('胶片横排', 3), media('翻转出图', 1),
    media('推近定格', 1), media('俯视桌面', 1), media('双卡前后', 2), media('带标题牌', 1), media('角落小卡', 1),
    media('环绕三卡', 3), media('立体相框', 1), media('A/B 并排', 2), media('竖排双卡', 2), media('宽幅横卡', 1)
  ],
  trans: [
    n('蓝光扫过'), n('卡片翻页'), n('百叶卡片'), n('方块翻转'), n('纵深穿越'),
    n('层层推开'), n('光圈扩散'), n('斜切光刃'), n('柔白闪场'), n('网格扫描'),
    n('双门合拢'), n('竖条推移'), n('菱形展开'), n('叠卡滑过'), n('光点汇聚'),
    n('卷帘上升'), n('横向波纹'), n('地板掠过'), n('卡片飞散'), n('十字展开')
  ]
}

export type AdPreset = {
  group: AdGroup
  index: number
  code: string
  label: string
  id: string
  name: string
  items?: readonly [number, number]
  numeric?: boolean
  percent?: boolean
  slots?: number
}

export const AD_PRESETS: AdPreset[] = (Object.keys(AD_GROUPS) as AdGroup[]).flatMap((group) =>
  SPECS[group].map((spec, index) => {
    const code = String(index + 1).padStart(2, '0')
    const info = AD_GROUPS[group]
    return {
      ...spec,
      group,
      index,
      code,
      id: `${info.kind === 'effect' ? 'fx-' : ''}er1-s9-${group}-${code}`,
      name: `${info.label} · ${spec.label}`
    }
  })
)

/** 示例条目（面板默认值、缩略图）。层叠结构从底层写起 */
export const AD_DEFAULT_ITEMS: Partial<Record<AdGroup, string>> = {
  title: '能源|芯片|模型|应用',
  layer: '能源:ENERGY|芯片:CHIPS|基础设施:INFRASTRUCTURE|模型:MODELS|应用:APPLICATIONS',
  compare: '模型:提供通用能力|应用:定义具体任务|基础设施:组织大规模算力',
  flow: '电力:持续供能|芯片:并行计算|机房:协同调度|模型:理解生成|应用:交付结果|用户:提出需求',
  data: '第一季:32|第二季:45|第三季:61|第四季:78|全年:86|目标:90'
}

/** 「名称:说明」/「名称:数值」拆开 */
export function adItems(raw: string): Array<{ name: string; note: string; value: number | null }> {
  return raw
    .split('|')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const m = /^(.*?)[:：](.*)$/.exec(part)
      const name = (m ? m[1] : part).trim()
      const note = (m ? m[2] : '').trim()
      const v = /[-+]?\d+(?:\.\d+)?/.exec(note || name)
      return { name, note, value: v ? Number(v[0]) : null }
    })
}
