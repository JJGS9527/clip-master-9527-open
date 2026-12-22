/**
 * 所有 AI 剪辑共用的「联想词库」：台词 / 关键词 → 能拍到的具体画面 → 检索词（英文给 YouTube / 图库，中文给素材库 / B 站）。
 *
 * ## 为什么要它
 *
 * 以前检索词全靠模型临场写，常见两种毛病（2026-10-13 罗斯福那两次日志）：
 * - 一条检索词塞三四个主题（"Great Depression 1930s breadline unemployment bank run stock market crash"），
 *   YouTube 只按其中一两个词给结果，别的主题等于没搜；
 * - 抽象词直接拿去搜（「金融」「萧条」「繁荣」），搜回来是讲解视频和图表，不是画面。
 *
 * 剪辑师找素材靠的是联想，而且**不分题材**：金融 → 交易大厅、华尔街、美联储；咖啡 → 手冲、拉花、咖啡机；
 * 黑洞 → 星系、望远镜、宇宙动画；口红 → 涂唇釉、试色；新手机 → 开箱、产品特写、发布会；治愈 → 暖光、窗边阳光。
 * 这里把这套联想写成一张表（新闻 / 历史 / 财经 + vlog / 科普 / 科技数码 / 美妆 / 美食 / 健身 / 家居 / 宠物 / 职场 / 学习 / 情感 + 情绪词），
 * 用在每一条「按文字找素材」的路上：联网搜视频（find_footage / search_web_media）、素材库按画面描述配台词
 * （plan_visual_edit，见 assocMatch）、口播 B-roll 编排（suggest_broll）、题材预设里的联想示例。
 *
 * 人名、事件名的联想（罗斯福 → 新政、炉边谈话、珍珠港）因题而异、写不成表：由模型在 find_footage 每条需求的
 * queries / keywords 里写（工具说明和技能里教它怎么联想，见 renderer/lib/footageFinder.ts）。
 * 这张表管的是「题材 / 物件 / 情绪 / 年代 / 地区」这些通用的联想，零成本、确定、可测，不额外调模型。
 *
 * 纯函数，主进程（search_web_media 的 expand）和渲染进程（find_footage、画面设计）共用。
 */

/**
 * 一种联想画面：zh 是画面（中文）、en 是英文检索词；syn 是画面描述里这样东西的常见叫法
 * （素材库的描述是看图模型写的中文：「唇釉涂在嘴唇上」里没有「口红」两个字）。syn 只用来对画面描述，不当台词触发词。
 */
export type FootageVisual = { zh: string; en: string; syn?: string[] }

export type FootageTopic = {
  id: string
  label: string
  /** 命中就联想这个题材：中文按子串，英文按整词（不分大小写）。只放台词里会说的、不容易误中的词 */
  triggers: string[]
  /** 联想到的画面：前面的更典型，检索词按顺序取 */
  visuals: FootageVisual[]
}

const v = (zh: string, en: string, syn?: string[]): FootageVisual => (syn?.length ? { zh, en, syn } : { zh, en })

/** 新闻 / 历史 / 财经 / 社会题材 → 画面。顺序 = 优先级（台词同时命中几个题材时，先列的先出检索词） */
const NEWS_TOPICS: readonly FootageTopic[] = [
  {
    id: 'stock',
    label: '股市',
    triggers: ['股市', '股票', '股价', '股民', '牛市', '熊市', '涨停', '跌停', '崩盘', '暴跌', '纳斯达克', '道琼斯', '标普', '证券', 'stock', 'stocks', 'shares', 'nasdaq', 'dow', 'bull market', 'bear market'],
    visuals: [
      v('交易所大厅', 'stock exchange trading floor', ['交易所', '交易大厅', '交易员']),
      v('股票行情屏', 'stock ticker board', ['行情', '大盘', '股价']),
      v('股市崩盘的人群', 'stock market crash panic'),
      v('华尔街铜牛', 'wall street charging bull', ['铜牛']),
      v('盯着行情的交易员', 'traders watching screens', ['交易员', '操盘']),
      v('红绿行情 K 线', 'stock market chart screen', ['k线', 'K线', '走势图'])
    ]
  },
  {
    id: 'finance',
    label: '金融',
    triggers: ['金融', '财经', '投资', '资本', '华尔街', '基金', '理财', '债券', '国债', '对冲', 'finance', 'financial', 'investment', 'investor', 'wall street', 'bond market', 'bonds'],
    // 前几条故意错开（街景 / 交易大厅 / 央行 / 钞票）：几条检索词搜回来的是不同的画面，不是同一批交易所视频
    visuals: [
      v('华尔街街景', 'wall street new york', ['华尔街']),
      v('交易所大厅', 'stock exchange trading floor', ['交易所', '交易大厅', '交易员']),
      v('美联储大楼', 'federal reserve building', ['美联储']),
      v('美元钞票', 'dollar bills money', ['美元', '钞票', '纸币', '现金']),
      v('银行金库', 'bank vault', ['金库', '保险柜']),
      v('纽约证券交易所', 'new york stock exchange', ['证券交易所']),
      v('金条', 'gold bars', ['金条', '黄金'])
    ]
  },
  {
    id: 'bank',
    label: '银行 / 货币',
    triggers: ['银行', '央行', '美联储', '利率', '降息', '加息', '货币', '美元', '人民币', '汇率', '印钞', '存款', '贷款', '黄金', 'bank', 'banks', 'banking', 'central bank', 'federal reserve', 'the fed', 'interest rate', 'interest rates', 'currency', 'dollar', 'yuan', 'gold'],
    visuals: [
      v('美联储大楼', 'federal reserve building', ['美联储']),
      v('印钞机', 'printing money banknotes', ['印钞', '钞票', '纸币']),
      v('点钞机数钱', 'cash counting machine', ['点钞', '数钱', '现金']),
      v('银行金库', 'bank vault', ['金库']),
      v('银行大厅', 'bank lobby customers', ['银行', '柜台']),
      v('金条', 'gold bars vault', ['金条', '黄金'])
    ]
  },
  {
    id: 'crisis',
    label: '经济危机 / 萧条',
    triggers: ['经济危机', '金融危机', '危机', '大萧条', '萧条', '衰退', '破产', '倒闭', '挤兑', '失业潮', 'recession', 'depression', 'crisis', 'bankruptcy', 'bank run', 'collapse'],
    visuals: [
      v('银行挤兑的人群', 'bank run crowd'),
      v('排队领救济粮', 'breadline'),
      v('施粥所', 'soup kitchen'),
      v('失业者排长队', 'unemployment line'),
      v('关门的商店', 'closed shops boarded up'),
      v('空荡的工厂', 'abandoned factory')
    ]
  },
  {
    id: 'inflation',
    label: '通胀 / 物价',
    triggers: ['通胀', '通货膨胀', '物价', '涨价', '油价', '菜价', '生活成本', 'inflation', 'prices', 'cost of living'],
    visuals: [
      v('超市价签', 'supermarket price tags'),
      v('加油站油价牌', 'gas station price sign'),
      v('购物车结账', 'shopping cart checkout'),
      v('一车钞票买面包', 'hyperinflation wheelbarrow money')
    ]
  },
  {
    id: 'jobs',
    label: '就业 / 劳工',
    triggers: ['失业', '就业', '裁员', '工人', '打工', '工资', '罢工', '工会', 'unemployment', 'layoffs', 'workers', 'jobs', 'wages', 'labor strike', 'workers strike', 'labor union', 'trade union'],
    visuals: [
      v('工厂工人', 'factory workers'),
      v('失业者排队', 'unemployment line'),
      v('招聘会', 'job fair crowd'),
      v('上班通勤人潮', 'commuters rush hour'),
      v('罢工纠察线', 'workers strike picket line')
    ]
  },
  {
    id: 'trade',
    label: '贸易 / 港口',
    triggers: ['贸易', '关税', '出口', '进口', '贸易战', '港口', '集装箱', '航运', '供应链', 'trade', 'tariff', 'tariffs', 'export', 'import', 'port', 'container', 'shipping', 'supply chain'],
    visuals: [
      v('集装箱货轮', 'container ship'),
      v('港口吊机', 'port cranes container terminal'),
      v('货车车队', 'cargo trucks highway'),
      v('仓库货架', 'warehouse logistics')
    ]
  },
  {
    id: 'industry',
    label: '工业 / 制造',
    triggers: ['工业', '制造', '工厂', '制造业', '生产线', '流水线', '钢铁', '产能', 'industry', 'industrial', 'manufacturing', 'factory', 'assembly line', 'steel'],
    visuals: [
      v('汽车流水线', 'assembly line'),
      v('钢厂钢水', 'steel mill molten metal'),
      v('焊接火花', 'welding sparks factory'),
      v('工业机械臂', 'robotic arms factory')
    ]
  },
  {
    id: 'energy',
    label: '能源',
    triggers: ['石油', '原油', '天然气', '能源', '电力', '电网', '煤炭', '核电', '光伏', '风电', '新能源', 'oil', 'crude', 'natural gas', 'energy', 'electricity', 'power plant', 'coal', 'nuclear power', 'solar', 'wind power'],
    visuals: [
      v('海上钻井平台', 'offshore oil rig'),
      v('磕头机抽油', 'oil pump jack'),
      v('炼油厂', 'oil refinery'),
      v('发电厂冷却塔', 'power plant cooling towers'),
      v('光伏电站', 'solar farm aerial'),
      v('风力发电机', 'wind turbines')
    ]
  },
  {
    id: 'tech',
    label: '科技 / 互联网',
    triggers: ['科技', '互联网', '网络', '软件', '程序员', '数据', '硅谷', '数字化', '算力', 'tech', 'technology', 'internet', 'software', 'data', 'silicon valley', 'digital'],
    visuals: [
      v('数据中心机房', 'data center servers', ['机房', '服务器', '机柜']),
      v('程序员写代码', 'programmer coding screen', ['程序员', '代码']),
      v('电路板特写', 'circuit board macro', ['电路板', '主板']),
      v('刷手机', 'smartphone scrolling', ['刷手机', '手机屏幕']),
      v('光纤', 'fiber optic cables', ['光纤', '网线'])
    ]
  },
  {
    id: 'ai',
    label: '人工智能 / 机器人',
    triggers: [
      '人工智能', '大模型', '机器人', '算法', '自动化', '智能体', 'ai工具', 'ai 工具', 'ai绘画', 'ai 绘画', 'ai生成', 'ai 生成', '提示词', '大语言模型',
      'ai', 'artificial intelligence', 'robot', 'robots', 'machine learning', 'automation', 'chatgpt', 'gpt', 'claude', 'deepseek', 'llm', 'aigc', 'prompt'
    ],
    visuals: [
      v('人形机器人', 'humanoid robot', ['机器人', '人形']),
      v('和 AI 对话的界面', 'person chatting with ai assistant on laptop', ['对话框', '聊天界面', '输入框']),
      v('工业机器人', 'industrial robots', ['机械臂']),
      v('数据中心 GPU', 'gpu server racks', ['服务器', '显卡', '机房']),
      v('神经网络动画', 'neural network animation', ['神经网络', '节点', '连线']),
      v('屏幕上的聊天机器人', 'chatbot on screen', ['聊天机器人'])
    ]
  },
  {
    id: 'chips',
    label: '芯片 / 半导体',
    triggers: ['芯片', '半导体', '光刻机', '晶圆', '台积电', '英伟达', 'chip', 'chips', 'semiconductor', 'wafer', 'tsmc', 'nvidia'],
    visuals: [v('晶圆厂无尘室', 'semiconductor clean room'), v('硅晶圆', 'silicon wafer'), v('芯片特写', 'microchip macro'), v('光刻机', 'lithography machine')]
  },
  {
    id: 'auto',
    label: '汽车',
    triggers: ['汽车', '电动车', '新能源车', '车企', '特斯拉', '比亚迪', '开车', '试驾', '驾驶', '新车', '提车', '自动驾驶', 'car', 'cars', 'electric vehicle', 'ev', 'tesla', 'automaker', 'driving', 'test drive'],
    visuals: [
      v('汽车工厂', 'car factory assembly', ['汽车工厂', '生产线']),
      v('开车第一视角', 'driving pov dashboard', ['开车', '方向盘', '驾驶', '仪表盘']),
      v('电动车充电', 'ev charging station', ['充电桩', '充电']),
      v('高速车流', 'highway traffic', ['车流', '高速', '公路']),
      v('车内', 'car interior dashboard', ['车内', '中控', '座椅']),
      v('车展', 'auto show', ['车展', '展台'])
    ]
  },
  {
    id: 'realestate',
    label: '房地产',
    triggers: ['房地产', '楼市', '房价', '买房', '地产', '烂尾', '房贷', 'real estate', 'housing', 'property', 'mortgage'],
    visuals: [v('塔吊林立的工地', 'construction cranes skyline'), v('住宅楼群', 'apartment buildings aerial'), v('售房牌', 'house for sale sign'), v('烂尾楼', 'unfinished buildings')]
  },
  {
    id: 'agri',
    label: '农业 / 粮食',
    triggers: ['农业', '农民', '粮食', '农田', '种地', '丰收', '饥荒', '旱灾', 'agriculture', 'farm', 'farmer', 'farmers', 'harvest', 'famine', 'crops'],
    visuals: [v('收割机收麦', 'combine harvester wheat'), v('田里劳作的农民', 'farmers working field'), v('拖拉机犁地', 'tractor plowing'), v('沙尘暴', 'dust bowl'), v('稻田', 'rice paddy')]
  },
  {
    id: 'medical',
    label: '医疗 / 疾病',
    triggers: ['医疗', '医院', '医生', '疾病', '病毒', '疫情', '瘟疫', '疫苗', '手术', '小儿麻痹', '残疾', '轮椅', 'medical', 'hospital', 'doctor', 'disease', 'virus', 'pandemic', 'vaccine', 'surgery', 'polio', 'wheelchair'],
    visuals: [v('医院走廊', 'hospital corridor'), v('手术室', 'surgery operating room'), v('显微镜下的实验室', 'lab microscope'), v('打疫苗', 'vaccine injection'), v('铁肺（小儿麻痹）', 'polio iron lung'), v('轮椅', 'wheelchair')]
  },
  {
    id: 'ww2',
    label: '二战',
    triggers: ['二战', '第二次世界大战', '珍珠港', '诺曼底', '纳粹', '希特勒', '斯大林格勒', '原子弹', '广岛', '太平洋战争', '租借法案', 'ww2', 'wwii', 'world war ii', 'world war 2', 'pearl harbor', 'normandy', 'd-day', 'nazi', 'hitler', 'lend-lease'],
    visuals: [
      v('二战新闻片', 'ww2 newsreel'),
      v('珍珠港遇袭', 'pearl harbor attack footage'),
      v('诺曼底登陆', 'd-day landing footage'),
      v('伦敦大轰炸', 'london blitz'),
      v('兵工厂女工', 'ww2 factory women workers'),
      v('胜利大游行', 'v-e day celebration')
    ]
  },
  {
    id: 'war',
    label: '战争 / 军事',
    triggers: ['战争', '战场', '军队', '士兵', '军事', '坦克', '战机', '轰炸', '导弹', '打仗', '入侵', '前线', 'war', 'battle', 'army', 'soldiers', 'troops', 'military', 'tank', 'tanks', 'bombing', 'missile', 'invasion'],
    visuals: [v('行军的士兵', 'soldiers marching'), v('坦克推进', 'tanks advancing'), v('炮兵开火', 'artillery firing'), v('战斗机编队', 'fighter jets'), v('战舰', 'warship navy'), v('战后废墟', 'war ruins city')]
  },
  {
    id: 'coldwar',
    label: '冷战',
    triggers: ['冷战', '苏联', '柏林墙', '核武', '核弹', '太空竞赛', '古巴导弹', 'cold war', 'soviet', 'ussr', 'berlin wall', 'nuclear weapons', 'cuban missile'],
    visuals: [v('柏林墙', 'berlin wall'), v('红场阅兵', 'red square military parade'), v('核试验蘑菇云', 'nuclear test mushroom cloud'), v('防空演习', 'duck and cover drill')]
  },
  {
    id: 'politics',
    label: '政治 / 选举',
    triggers: ['政治', '选举', '大选', '总统', '国会', '议会', '竞选', '投票', '就职', '政府', '政党', '首相', '执政', 'politics', 'election', 'president', 'congress', 'parliament', 'campaign', 'vote', 'voting', 'inauguration', 'government'],
    visuals: [
      v('国会大厦', 'capitol building washington'),
      v('白宫', 'white house'),
      v('竞选集会人群', 'campaign rally crowd'),
      v('投票站', 'voters ballot box'),
      v('总统就职典礼', 'presidential inauguration'),
      v('讲台记者会', 'press conference podium')
    ]
  },
  {
    id: 'speech',
    label: '演讲 / 广播',
    triggers: ['演讲', '讲话', '发言', '宣布', '广播', '炉边谈话', '致辞', '宣誓', 'speech', 'inaugural address', 'announces', 'radio', 'broadcast', 'fireside chat', 'oath'],
    visuals: [v('讲台演讲', 'speech at podium'), v('对着话筒广播', 'radio broadcast microphone'), v('围着收音机听广播的一家人', 'family listening to radio'), v('台下鼓掌的人群', 'crowd applauding')]
  },
  {
    id: 'diplomacy',
    label: '外交',
    triggers: ['外交', '峰会', '会谈', '谈判', '条约', '联合国', '盟国', '同盟', '雅尔塔', 'diplomacy', 'summit', 'treaty', 'united nations', 'allies', 'yalta'],
    visuals: [v('峰会握手', 'leaders summit handshake'), v('签署条约', 'treaty signing'), v('联合国大会', 'united nations general assembly'), v('各国国旗', 'flags of nations')]
  },
  {
    id: 'law',
    label: '法律 / 司法',
    triggers: ['法院', '法官', '审判', '判决', '法律', '最高法院', '诉讼', '律师', '宪法', '违宪', 'court', 'judge', 'trial', 'supreme court', 'lawyer', 'constitution'],
    visuals: [v('法庭', 'courtroom'), v('法槌', 'judge gavel'), v('最高法院大楼', 'supreme court building'), v('手铐', 'handcuffs arrest')]
  },
  {
    id: 'protest',
    label: '抗议 / 社会运动',
    triggers: ['抗议', '游行', '示威', '骚乱', '暴动', '民权', 'protest', 'protests', 'protest march', 'demonstration', 'riot', 'civil rights'],
    visuals: [v('游行人群', 'protest march crowd'), v('举标语', 'protesters holding signs'), v('防暴警察', 'riot police'), v('民权运动', 'civil rights march')]
  },
  {
    id: 'migration',
    label: '移民',
    triggers: ['移民', '难民', '边境', '偷渡', 'immigration', 'immigrants', 'refugee', 'refugees', 'border'],
    visuals: [v('埃利斯岛移民', 'ellis island immigrants'), v('边境墙', 'border wall'), v('难民营', 'refugee camp')]
  },
  {
    id: 'city',
    label: '城市',
    triggers: ['城市', '都市', '街道', '市中心', '高楼', '夜景', '摩天楼', 'city', 'urban', 'street', 'downtown', 'skyline', 'skyscraper'],
    visuals: [v('城市天际线', 'city skyline aerial'), v('街头人潮', 'busy street crowd'), v('夜晚车流', 'city traffic night'), v('地铁通勤', 'subway commuters')]
  },
  {
    id: 'transport',
    label: '交通 / 运输',
    triggers: ['交通', '航空', '飞机', '机场', '铁路', '高铁', '火车', '地铁', 'transport', 'airline', 'airplane', 'airport', 'railway', 'train', 'trains'],
    visuals: [v('飞机起飞', 'airplane takeoff'), v('高铁', 'high speed train'), v('货运火车', 'freight train'), v('机场航站楼', 'airport terminal')]
  },
  {
    id: 'space',
    label: '太空 / 航天',
    triggers: ['太空', '航天', '火箭', '宇航员', '卫星', '登月', '空间站', '火星', 'outer space', 'space race', 'spaceflight', 'rocket', 'astronaut', 'satellite', 'moon landing', 'nasa', 'mars'],
    visuals: [v('火箭发射', 'rocket launch'), v('太空行走', 'astronaut spacewalk'), v('太空中的地球', 'earth from space'), v('阿波罗登月', 'apollo moon landing'), v('任务控制中心', 'mission control')]
  },
  {
    id: 'climate',
    label: '气候 / 灾害',
    triggers: ['气候', '环境', '污染', '全球变暖', '洪水', '干旱', '地震', '山火', '火灾', '台风', '飓风', '灾害', 'climate', 'pollution', 'global warming', 'flood', 'drought', 'earthquake', 'wildfire', 'hurricane', 'disaster'],
    visuals: [v('冰川崩塌', 'glacier melting'), v('山火', 'wildfire burning forest'), v('洪水淹没街道', 'flooded streets'), v('龟裂的土地', 'drought cracked earth'), v('工厂烟囱', 'factory smoke pollution')]
  },
  {
    id: 'retail',
    label: '消费 / 零售',
    triggers: ['消费', '零售', '购物', '商场', '超市', '电商', '快递', '外卖', '品牌', 'consumer', 'retail', 'shopping', 'mall', 'ecommerce', 'delivery'],
    visuals: [v('商场人流', 'shopping mall crowd'), v('超市收银', 'supermarket checkout'), v('仓库传送带包裹', 'warehouse packages conveyor'), v('快递车', 'delivery van')]
  },
  {
    id: 'media',
    label: '媒体 / 新闻',
    triggers: ['媒体', '报纸', '电视台', '记者', '舆论', '头条', 'media', 'newspaper', 'journalist', 'headline', 'headlines'],
    visuals: [v('报纸印刷机', 'newspaper printing press'), v('报纸头条', 'newspaper headlines'), v('记者举相机', 'press photographers'), v('电视演播室', 'tv news studio')]
  },
  {
    id: 'education',
    label: '教育',
    triggers: ['教育', '学校', '学生', '大学', '高考', '老师', '课堂', 'education', 'school', 'students', 'university', 'exam', 'teacher'],
    visuals: [v('教室上课', 'classroom students'), v('大学校园', 'university campus'), v('毕业典礼', 'graduation ceremony'), v('考场', 'exam hall')]
  },
  {
    id: 'sports',
    label: '体育',
    triggers: ['体育', '比赛', '足球', '篮球', '奥运', '冠军', '运动员', 'sports', 'football', 'soccer', 'basketball', 'olympics', 'athlete'],
    visuals: [v('体育场观众', 'stadium crowd'), v('足球比赛', 'football match'), v('奥运开幕式', 'olympic opening ceremony')]
  },
  {
    id: 'crime',
    label: '犯罪 / 治安',
    triggers: ['犯罪', '警察', '黑帮', '毒品', '诈骗', '监狱', '禁酒', '谋杀', 'crime', 'police', 'gangster', 'mafia', 'drugs', 'fraud', 'prison', 'prohibition'],
    visuals: [v('警车警灯', 'police car lights'), v('警戒线', 'crime scene tape'), v('监狱铁栏', 'prison bars'), v('禁酒令时期倒酒', 'prohibition pouring alcohol')]
  },
  {
    id: 'life',
    label: '家庭 / 生活',
    triggers: ['家庭', '孩子', '婚姻', '养老', '老人', '童年', 'family', 'children', 'kids', 'marriage', 'elderly', 'childhood'],
    visuals: [v('一家人吃饭', 'family dinner'), v('孩子玩耍', 'children playing'), v('老人', 'elderly people'), v('婚礼', 'wedding')]
  },
  {
    id: 'biography',
    label: '人物生平',
    triggers: ['传记', '生平', '一生', '出生', '去世', '逝世', '葬礼', '童年', '晚年', '遗产', 'biography', 'life story', 'born', 'died', 'death', 'funeral', 'legacy'],
    visuals: [v('老照片', 'old photographs archive'), v('葬礼送行队伍', 'funeral procession'), v('纪念碑', 'memorial monument'), v('报纸讣告头条', 'newspaper headline death')]
  }
]

/**
 * 生活 / vlog、美妆、美食、健身、家居、宠物、职场、学习、情感、科技数码、科普 → 画面。
 *
 * 触发词只放台词里会说、又不容易误中的词（「运动」会撞「民权运动」、「花」会撞「花钱」、「会议」会撞「雅尔塔会议」，
 * 英文的 foundation / plants / steam / dream 会撞基金会、电厂、蒸汽机、I have a dream），
 * syn 放画面描述里的常见叫法（看图模型写「唇釉涂在嘴唇上」，不会写「口红」）。
 */
const LIFE_TOPICS: readonly FootageTopic[] = [
  // ── 生活 / vlog ──
  {
    id: 'coffee',
    label: '咖啡',
    triggers: ['咖啡', '拿铁', '冰美式', '美式咖啡', '手冲', '咖啡豆', '咖啡馆', '咖啡店', '咖啡机', '拉花', '星巴克', '瑞幸', 'coffee', 'latte', 'espresso', 'cafe', 'barista'],
    visuals: [
      v('手冲咖啡', 'pour over coffee', ['手冲', '滤杯', '咖啡壶', '冲咖啡']),
      v('拉花', 'latte art', ['拉花', '拿铁', '奶泡']),
      v('咖啡机萃取', 'espresso machine extraction', ['咖啡机', '萃取', '意式']),
      v('咖啡豆', 'coffee beans close up', ['咖啡豆', '磨豆']),
      v('咖啡馆', 'cozy cafe interior', ['咖啡馆', '咖啡店', '吧台']),
      v('一杯咖啡', 'coffee cup on table morning light', ['咖啡杯', '一杯咖啡'])
    ]
  },
  {
    id: 'tea',
    label: '茶饮',
    triggers: ['喝茶', '泡茶', '茶叶', '奶茶', '茶馆', '茶园', '绿茶', '红茶', '普洱', '茶杯', '茶壶', '茶道', '抹茶', 'tea', 'bubble tea', 'matcha'],
    visuals: [
      v('泡茶倒茶', 'pouring tea', ['泡茶', '倒茶', '茶壶', '茶杯', '茶具']),
      v('茶叶舒展', 'tea leaves in water', ['茶叶', '茶汤']),
      v('奶茶', 'bubble tea drink', ['奶茶', '珍珠', '吸管']),
      v('茶园', 'tea plantation hills', ['茶园', '采茶'])
    ]
  },
  {
    id: 'morning',
    label: '早晨 / 日常',
    triggers: ['早上', '早晨', '清晨', '起床', '醒来', '闹钟', '早餐', '早饭', '晨练', '日常', 'morning', 'wake up', 'breakfast', 'morning routine', 'daily routine'],
    visuals: [
      v('晨光照进窗', 'morning sunlight through window', ['晨光', '窗帘', '阳光照进']),
      v('闹钟响', 'alarm clock ringing', ['闹钟']),
      v('起床伸懒腰', 'waking up stretching in bed', ['起床', '伸懒腰', '被窝']),
      v('早餐', 'breakfast table', ['早餐', '早饭', '煎蛋', '吐司', '牛奶']),
      v('洗漱', 'brushing teeth morning routine', ['刷牙', '洗脸', '洗漱'])
    ]
  },
  {
    id: 'night',
    label: '夜晚',
    // 不认「晚上」「夜里」：叙事里太常见（「晚上围着篝火聊天」），一说就联想城市夜景
    triggers: ['深夜', '熬夜', '夜晚', '半夜', '凌晨', '夜景', '夜色', 'late night', 'midnight'],
    visuals: [
      v('城市夜景', 'city lights at night', ['夜景', '霓虹', '灯光', '夜晚']),
      v('深夜台灯', 'desk lamp late night', ['台灯', '深夜']),
      v('夜空星星', 'night sky stars', ['星空', '星星', '月亮', '月光']),
      v('床上看手机', 'scrolling phone in bed at night', ['床上', '手机屏幕'])
    ]
  },
  {
    id: 'travel',
    label: '旅行',
    triggers: ['旅行', '旅游', '出游', '行李箱', '机票', '酒店', '民宿', '自驾', '景点', '度假', '护照', '出国', 'travel', 'trip', 'vacation', 'hotel', 'road trip', 'tourist'],
    visuals: [
      v('拖着行李箱', 'walking with suitcase airport', ['行李箱', '拉杆箱']),
      v('飞机窗外的云', 'airplane window view clouds', ['飞机', '舷窗', '云海']),
      v('酒店房间', 'hotel room', ['酒店', '民宿', '客房']),
      v('自驾公路', 'road trip car driving', ['自驾', '公路', '车窗外']),
      v('景点游客', 'tourists at landmark', ['景点', '游客', '打卡']),
      v('护照和地图', 'passport and map travel planning', ['护照', '地图'])
    ]
  },
  {
    id: 'citywalk',
    label: '城市漫步',
    triggers: ['citywalk', 'city walk', '逛街', '压马路', '小巷', '老街', '胡同', '街头', '街区', '街拍', '散步', 'street walk'],
    visuals: [
      v('老街小巷', 'old town alley street', ['小巷', '老街', '胡同', '巷子']),
      v('街边小店', 'street shops storefronts', ['小店', '店铺', '门面']),
      v('街头人流', 'people walking street', ['行人', '街头', '人流']),
      v('第一视角走路', 'walking pov street', ['走路', '脚步'])
    ]
  },
  {
    id: 'nature',
    label: '自然风景',
    triggers: [
      '风景', '大自然', '山里', '山顶', '山间', '爬山', '登山', '徒步', '森林', '树林', '湖边', '湖面', '河边', '瀑布', '草原', '峡谷', '日出', '日落', '夕阳', '晚霞', '云海',
      'nature', 'mountain', 'mountains', 'hiking', 'forest', 'lake', 'waterfall', 'sunset', 'sunrise', 'landscape'
    ],
    visuals: [
      v('山间云雾', 'misty mountains aerial', ['山峰', '群山', '云雾', '山顶']),
      v('林间阳光', 'sunlight through forest trees', ['森林', '树林', '树木']),
      v('湖面倒影', 'calm lake reflection', ['湖面', '湖水', '倒影']),
      v('日落晚霞', 'sunset golden hour sky', ['日落', '夕阳', '晚霞']),
      v('徒步山路', 'hiking trail mountain', ['徒步', '山路', '登山']),
      v('瀑布', 'waterfall', ['瀑布', '溪流'])
    ]
  },
  {
    id: 'sea',
    label: '海边',
    triggers: ['海边', '大海', '海滩', '沙滩', '海浪', '冲浪', '海岛', '潜水', 'beach', 'ocean', 'sea', 'surfing'],
    visuals: [
      v('海浪拍岸', 'ocean waves crashing shore', ['海浪', '浪花', '海水']),
      v('沙滩', 'sandy beach footprints', ['沙滩', '海滩', '脚印']),
      v('海岛航拍', 'tropical island aerial', ['海岛', '海湾']),
      v('海边日落', 'sunset over the sea', ['海边', '海平面'])
    ]
  },
  {
    id: 'camping',
    label: '露营 / 户外',
    triggers: ['露营', '帐篷', '篝火', '野餐', '户外', '营地', 'camping', 'tent', 'campfire', 'picnic', 'outdoor'],
    visuals: [
      v('帐篷营地', 'camping tent campsite', ['帐篷', '营地']),
      v('篝火', 'campfire at night', ['篝火', '火堆']),
      v('野餐', 'picnic blanket', ['野餐', '野餐垫']),
      v('户外煮咖啡', 'outdoor camping coffee', ['户外', '炉具'])
    ]
  },
  {
    id: 'weather',
    label: '天气 / 季节',
    triggers: ['下雨', '雨天', '雨水', '大雨', '下雪', '雪天', '雪景', '春天', '夏天', '秋天', '冬天', '樱花', '落叶', '枫叶', '阴天', '晴天', '彩虹', 'rain', 'rainy', 'snow', 'snowing', 'autumn', 'cherry blossom'],
    visuals: [
      v('雨滴打在窗上', 'rain drops on window', ['雨滴', '下雨', '雨水', '雨']),
      v('下雪', 'snow falling', ['雪', '下雪', '雪景', '积雪']),
      v('樱花', 'cherry blossoms', ['樱花', '花瓣']),
      v('秋天落叶', 'autumn leaves falling', ['落叶', '枫叶', '黄叶']),
      v('撑伞的路人', 'people with umbrellas in rain', ['雨伞', '撑伞']),
      v('夏日阳光', 'summer sunshine', ['阳光', '烈日'])
    ]
  },
  {
    id: 'home',
    label: '家居',
    triggers: ['家居', '装修', '客厅', '卧室', '沙发', '收纳', '打扫', '大扫除', '租房', '软装', '家具', '出租屋', 'interior', 'living room', 'bedroom', 'home decor', 'cleaning', 'apartment tour'],
    visuals: [
      v('客厅', 'cozy living room interior', ['客厅', '沙发', '茶几']),
      v('卧室', 'bedroom interior', ['卧室', '床铺']),
      v('收纳整理', 'organizing closet storage', ['收纳', '整理', '衣柜', '抽屉']),
      v('打扫', 'cleaning the house', ['打扫', '擦桌子', '拖地', '吸尘']),
      v('装修', 'home renovation painting wall', ['装修', '刷墙', '施工']),
      v('绿植', 'indoor plants', ['绿植', '盆栽'])
    ]
  },
  {
    id: 'pet',
    label: '宠物',
    triggers: ['宠物', '猫', '猫咪', '小猫', '养猫', '撸猫', '橘猫', '狗', '狗狗', '小狗', '养狗', '遛狗', '铲屎官', '猫粮', '狗粮', '猫砂', 'cat', 'cats', 'kitten', 'dog', 'dogs', 'puppy', 'pet', 'pets'],
    visuals: [
      v('猫咪特写', 'cat close up', ['猫', '猫咪', '小猫']),
      v('狗狗奔跑', 'dog running', ['狗', '狗狗', '小狗']),
      v('撸猫', 'petting a cat', ['撸猫', '抚摸']),
      v('遛狗', 'walking the dog', ['遛狗', '牵绳']),
      v('喂食', 'feeding pet food bowl', ['猫粮', '狗粮', '食盆']),
      v('猫在睡觉', 'cat sleeping', ['睡着的猫', '打盹'])
    ]
  },
  // ── 美食 ──
  {
    id: 'cooking',
    label: '做饭',
    triggers: [
      '做饭', '下厨', '厨房', '炒菜', '切菜', '菜谱', '家常菜', '食谱', '烹饪', '煎蛋', '煮面', '炖汤', '烤箱', '空气炸锅', '电饭煲', '食材',
      '下锅', '翻炒', '焯水', '腌制', '调料', '酱油', '红烧', '清蒸', '切块', '切丝', '五花肉', '排骨', '鸡翅', '牛排', '做法',
      'cooking', 'recipe', 'chef', 'home cooking'
    ],
    visuals: [
      v('切菜', 'chopping vegetables', ['切菜', '切块', '切丝', '菜刀', '砧板']),
      v('锅里翻炒', 'stir fry in wok', ['翻炒', '下锅', '炒锅', '炒菜', '颠勺']),
      v('煎蛋', 'frying egg in pan', ['煎蛋', '平底锅', '煎']),
      v('锅里冒热气', 'steaming pot soup', ['汤锅', '炖', '煮']),
      v('食材', 'fresh ingredients on table', ['食材', '蔬菜']),
      v('厨房', 'home kitchen', ['厨房', '灶台'])
    ]
  },
  {
    id: 'food',
    label: '美食',
    triggers: [
      '美食', '好吃', '探店', '吃播', '餐厅', '饭店', '小吃', '夜市', '火锅', '烧烤', '撸串', '拉面', '面条', '甜品', '蛋糕', '面包', '甜点', '馋',
      '红烧肉', '饺子', '包子', '炒饭', '汉堡', '披萨', '寿司', '烤鸭', '小龙虾', '螺蛳粉', '麻辣烫', '米线',
      'food', 'restaurant', 'street food', 'hot pot', 'bbq', 'barbecue', 'dessert', 'noodles', 'delicious'
    ],
    visuals: [
      v('热气腾腾的菜', 'steaming hot dish close up', ['热气腾腾', '菜品', '一桌菜']),
      v('火锅沸腾', 'hot pot boiling', ['火锅', '锅底']),
      v('烧烤', 'barbecue skewers grill', ['烧烤', '烤串', '炭火']),
      v('夜市小吃', 'night market street food', ['夜市', '小吃', '摊位']),
      v('甜品', 'dessert cake', ['甜品', '蛋糕', '奶油']),
      v('餐厅用餐', 'restaurant dining', ['餐厅', '饭店', '用餐']),
      v('筷子夹菜', 'chopsticks picking food', ['筷子', '夹菜'])
    ]
  },
  // ── 健身 / 健康 ──
  {
    id: 'fitness',
    label: '健身',
    triggers: [
      '健身', '健身房', '锻炼', '做运动', '跑步', '晨跑', '夜跑', '跑步机', '举铁', '撸铁', '哑铃', '杠铃', '瑜伽', '普拉提', '拉伸', '减肥', '减脂', '增肌', '马拉松', '深蹲', '腹肌',
      'gym', 'workout', 'fitness', 'running', 'yoga', 'weight loss'
    ],
    visuals: [
      v('健身房撸铁', 'gym weightlifting', ['健身房', '杠铃', '器械', '举铁']),
      v('跑步', 'running outdoors', ['跑步', '慢跑', '跑道']),
      v('瑜伽', 'yoga stretching', ['瑜伽', '瑜伽垫', '拉伸']),
      v('哑铃', 'dumbbell workout', ['哑铃']),
      v('流汗', 'sweating workout close up', ['汗水', '流汗', '擦汗']),
      v('跑步机', 'treadmill running', ['跑步机'])
    ]
  },
  {
    id: 'health',
    label: '睡眠 / 健康',
    triggers: ['睡眠', '睡觉', '失眠', '作息', '养生', '体检', '早睡', '营养', '维生素', '喝水', 'sleep', 'insomnia', 'nutrition'],
    visuals: [
      v('睡觉', 'person sleeping in bed', ['睡觉', '熟睡', '被子', '枕头']),
      v('失眠', 'insomnia awake at night', ['失眠', '睁着眼']),
      v('喝水', 'drinking glass of water', ['喝水', '水杯']),
      v('健康饮食', 'healthy salad bowl', ['沙拉', '水果', '轻食']),
      v('体检', 'medical checkup', ['体检', '听诊器'])
    ]
  },
  // ── 职场 / 学习 / 育儿 / 情感 ──
  {
    id: 'office',
    label: '职场 / 上班',
    triggers: ['上班', '下班', '职场', '办公室', '工位', '开会', '同事', '老板', '面试', '简历', '汇报', '写字楼', '打工人', '通勤', '辞职', '跳槽', '加班', 'office', 'coworker', 'boss', 'job interview', 'commute'],
    visuals: [
      v('办公室工位', 'office desk workspace', ['办公室', '工位', '办公桌']),
      v('开会', 'business meeting room', ['开会', '会议室']),
      v('敲键盘', 'typing on laptop keyboard', ['键盘', '打字']),
      v('面试', 'job interview', ['面试', '面试官']),
      v('通勤', 'commuters subway rush hour', ['通勤', '地铁', '早高峰']),
      v('写字楼', 'office building skyline', ['写字楼'])
    ]
  },
  {
    id: 'study',
    label: '学习 / 读书',
    triggers: ['学习', '读书', '看书', '复习', '自习', '笔记', '图书馆', '背单词', '考研', '考公', '书单', '阅读', '刷题', '备考', 'study', 'studying', 'reading', 'books'],
    visuals: [
      v('图书馆', 'library bookshelves', ['图书馆', '书架']),
      v('翻书', 'turning book pages', ['翻书', '书页', '书本']),
      v('记笔记', 'writing notes in notebook', ['笔记', '写字', '钢笔']),
      v('书桌学习', 'studying at desk with lamp', ['书桌', '台灯']),
      v('窗边看书', 'reading book by window', ['看书', '读书'])
    ]
  },
  {
    id: 'parenting',
    label: '育儿',
    triggers: ['宝宝', '婴儿', '育儿', '带娃', '奶粉', '幼儿园', '亲子', '新生儿', '宝妈', '哄睡', '辅食', 'toddler', 'parenting', 'newborn'],
    visuals: [
      v('婴儿小手', 'baby hand holding finger', ['婴儿', '宝宝', '小手']),
      v('亲子玩耍', 'parent playing with child', ['亲子', '陪孩子']),
      v('幼儿园', 'kindergarten kids', ['幼儿园', '小朋友']),
      v('抱着宝宝', 'mother holding baby', ['抱着宝宝', '妈妈'])
    ]
  },
  {
    id: 'relationship',
    label: '情感 / 恋爱',
    triggers: ['恋爱', '爱情', '男朋友', '女朋友', '男友', '女友', '情侣', '分手', '约会', '暗恋', '表白', '前任', '异地恋', '求婚', 'love', 'couple', 'dating', 'breakup', 'boyfriend', 'girlfriend'],
    visuals: [
      v('情侣牵手', 'couple holding hands', ['情侣', '牵手']),
      v('约会', 'romantic dinner date', ['约会', '烛光晚餐']),
      v('分手后的背影', 'sad person walking alone', ['背影', '独自']),
      v('拥抱', 'couple hugging', ['拥抱']),
      v('婚礼', 'wedding ceremony', ['婚礼', '婚纱', '戒指'])
    ]
  },
  // ── 穿搭 / 美妆 ──
  {
    id: 'fashion',
    label: '穿搭',
    triggers: ['穿搭', '衣服', '服装', '衣柜', '裙子', '外套', '大衣', '卫衣', '牛仔裤', '鞋子', '球鞋', '包包', '时尚', '潮流', '试穿', '衣品', 'ootd', 'outfit', 'fashion', 'clothes', 'sneakers', 'handbag'],
    visuals: [
      v('衣架上的衣服', 'clothing rack', ['衣架', '衣服', '挂着的']),
      v('对镜试穿', 'trying on outfit in mirror', ['试穿', '穿衣镜', '镜子']),
      v('球鞋', 'sneakers close up', ['球鞋', '鞋子', '运动鞋']),
      v('包包', 'designer handbag', ['包包', '手提包', '背包']),
      v('走秀', 'fashion runway show', ['走秀', '秀场', 't台'])
    ]
  },
  {
    id: 'skincare',
    label: '护肤',
    triggers: [
      '护肤', '精华', '精华液', '面霜', '乳液', '爽肤水', '水乳', '面膜', '洗面奶', '洁面', '防晒', '卸妆', '保湿', '美白', '抗老', '抗皱', '痘痘', '毛孔', '敏感肌', '油皮', '干皮', '肤质', '皮肤', '成分',
      'skincare', 'skin care', 'serum', 'moisturizer', 'sunscreen', 'toner', 'cleanser'
    ],
    visuals: [
      v('滴管精华', 'serum dropper on skin', ['精华', '精华液', '滴管', '原液', '安瓶']),
      v('面霜质地', 'face cream texture swatch', ['面霜', '乳霜', '乳液', '质地']),
      v('敷面膜', 'applying face mask', ['面膜']),
      v('洗脸', 'washing face foam cleanser', ['洗脸', '洗面奶', '洁面', '泡沫']),
      v('涂防晒', 'applying sunscreen', ['防晒']),
      v('皮肤特写', 'skin texture close up', ['皮肤', '毛孔', '肌肤'])
    ]
  },
  {
    id: 'makeup',
    label: '彩妆',
    triggers: [
      '化妆', '彩妆', '美妆', '化妆品', '口红', '唇膏', '唇釉', '唇彩', '粉底', '粉底液', '气垫', '遮瑕', '眼影', '眼线', '睫毛', '腮红', '眉笔', '高光', '定妆', '试色', '妆容', '底妆', '上妆',
      'makeup', 'lipstick', 'eyeshadow', 'mascara', 'blush'
    ],
    visuals: [
      v('涂口红', 'applying lipstick close up', ['口红', '唇膏', '唇釉', '唇彩', '嘴唇', '试色']),
      v('上粉底', 'applying foundation makeup', ['粉底', '气垫', '底妆', '粉扑', '美妆蛋']),
      v('眼影盘', 'eyeshadow palette', ['眼影', '眼妆']),
      v('化妆刷', 'makeup brushes', ['化妆刷', '刷子']),
      v('对镜化妆', 'woman doing makeup in mirror', ['化妆', '镜子', '妆容', '梳妆台']),
      v('刷睫毛', 'mascara application', ['睫毛', '睫毛膏'])
    ]
  },
  {
    id: 'hair',
    label: '发型 / 美发',
    triggers: ['头发', '发型', '洗头', '吹头发', '染发', '烫发', '剪头发', '理发', '脱发', '发量', '护发', 'hair', 'hairstyle', 'haircut'],
    visuals: [
      v('吹头发', 'blow drying hair', ['吹风机', '吹头发']),
      v('梳头', 'brushing hair', ['梳子', '梳头', '长发']),
      v('理发店', 'barber haircut', ['理发', '剪发', '理发店']),
      v('洗头', 'washing hair shampoo', ['洗头', '洗发'])
    ]
  },
  {
    id: 'nails',
    label: '美甲',
    triggers: ['美甲', '指甲', '甲油', 'nails', 'manicure'],
    visuals: [v('美甲', 'manicure nail art close up', ['美甲', '指甲']), v('涂指甲油', 'painting nail polish', ['甲油', '涂指甲']), v('美甲店', 'nail salon', ['美甲店'])]
  },
  {
    id: 'perfume',
    label: '香水',
    triggers: ['香水', '香氛', 'perfume', 'fragrance'],
    visuals: [v('香水瓶', 'perfume bottle close up', ['香水', '香水瓶']), v('喷香水', 'spraying perfume on wrist', ['喷香水']), v('香水陈列', 'perfume bottles display', ['香水柜', '陈列'])]
  },
  // ── 科技 / 数码 ──
  {
    id: 'phone',
    label: '手机',
    triggers: ['手机', '新手机', '智能手机', 'iphone', '苹果手机', '安卓', '华为', '小米', '荣耀', '折叠屏', '续航', '快充', '开箱', 'smartphone', 'phone', 'android', 'unboxing'],
    visuals: [
      v('手机开箱', 'smartphone unboxing', ['开箱', '包装盒', '拆封']),
      v('手机特写', 'smartphone product close up', ['手机', '机身']),
      v('刷手机', 'scrolling on phone', ['刷手机', '滑动屏幕']),
      v('充电', 'phone charging cable', ['充电', '充电器', '数据线', '续航', '快充', '电量', '电池']),
      v('发布会', 'tech product launch event stage', ['发布会', '新品'])
    ]
  },
  {
    id: 'computer',
    label: '电脑 / 外设',
    triggers: ['电脑', '笔记本电脑', '台式机', '键盘', '机械键盘', '鼠标', '显卡', '显示器', '平板', 'ipad', 'macbook', '桌搭', 'laptop', 'computer', 'keyboard', 'gpu', 'tablet', 'desk setup'],
    visuals: [
      v('笔记本电脑', 'laptop on desk', ['笔记本', '电脑']),
      v('机械键盘', 'mechanical keyboard typing', ['键盘', '打字']),
      v('桌面设备', 'desk setup monitor rgb', ['显示器', '桌面', '桌搭']),
      v('显卡', 'graphics card gpu', ['显卡', '主板']),
      v('平板', 'tablet drawing', ['平板', 'ipad'])
    ]
  },
  {
    id: 'coding',
    label: '编程 / 软件',
    triggers: ['代码', '编程', '写代码', '开发者', '网页', '网站', 'app', '插件', '终端', '命令行', '脚本', 'github', 'api', 'bug', '部署', 'coding', 'programming', 'developer', 'software', 'website'],
    visuals: [
      v('屏幕上的代码', 'code on screen', ['代码', '编辑器']),
      v('敲代码', 'programmer typing code', ['写代码', '程序员']),
      v('终端命令行', 'terminal command line', ['终端', '命令行']),
      v('手机应用界面', 'mobile app interface', ['应用', '界面', 'app']),
      v('网页', 'browsing website on laptop', ['网页', '浏览器', '网站'])
    ]
  },
  {
    id: 'camera',
    label: '相机 / 摄影',
    triggers: ['相机', '拍照', '摄影', '摄像', '单反', '微单', '无人机', '航拍', '运动相机', '稳定器', '拍视频', 'camera', 'photography', 'filming'],
    visuals: [
      v('相机特写', 'camera close up', ['相机', '单反', '微单']),
      v('拍照', 'taking photos with camera', ['拍照', '摄影']),
      v('无人机', 'drone flying', ['无人机']),
      v('航拍', 'aerial drone shot', ['航拍', '俯瞰']),
      v('手持稳定器拍摄', 'filming with gimbal', ['稳定器', '拍摄'])
    ]
  },
  {
    id: 'audio',
    label: '耳机 / 音响',
    triggers: ['耳机', '降噪', '音箱', '音响', '蓝牙耳机', 'headphones', 'earbuds'],
    visuals: [v('戴耳机', 'wearing headphones', ['耳机', '头戴']), v('无线耳机', 'wireless earbuds case', ['耳机盒', '入耳']), v('音箱', 'bluetooth speaker', ['音箱', '音响'])]
  },
  {
    id: 'gaming',
    label: '游戏',
    triggers: ['游戏', '打游戏', '玩游戏', '电竞', '手柄', '主机游戏', 'ps5', 'nintendo switch', '王者荣耀', '原神', 'gaming', 'video game', 'esports', 'controller'],
    visuals: [
      v('游戏手柄', 'game controller in hands', ['手柄']),
      v('打游戏', 'playing video games', ['打游戏', '游戏画面']),
      v('电竞比赛', 'esports arena', ['电竞', '比赛现场']),
      v('电竞桌面', 'gaming setup rgb lights', ['电竞椅', '灯效'])
    ]
  },
  {
    id: 'social',
    label: '社交媒体 / 直播',
    triggers: ['短视频', '抖音', '快手', '小红书', 'b站', '视频号', '直播间', '网红', '博主', 'up主', '点赞', '粉丝', '流量', '评论区', '热搜', '自媒体', 'social media', 'influencer', 'tiktok', 'youtube', 'livestream'],
    visuals: [
      v('刷短视频', 'scrolling short videos on phone', ['刷视频', '短视频']),
      v('直播带货', 'live streaming selling products', ['直播', '带货', '补光灯']),
      v('点赞通知', 'social media likes notifications', ['点赞', '通知']),
      v('博主拍摄', 'content creator filming ring light', ['博主', '补光灯', '自拍'])
    ]
  },
  {
    id: 'ecommerce',
    label: '带货 / 网购',
    triggers: ['下单', '链接', '优惠', '折扣', '包邮', '划算', '性价比', '平替', '种草', '拔草', '囤货', '双十一', '购物车', '好物', 'sale', 'discount'],
    visuals: [
      v('快递包裹', 'delivery package unboxing', ['快递', '包裹', '拆快递']),
      v('手机下单', 'online shopping on phone', ['下单', '购物车', '付款']),
      v('折扣价签', 'discount sale tag', ['折扣', '打折', '价签']),
      v('商品陈列', 'product display shelf', ['货架', '陈列']),
      v('产品展示', 'product showcase turntable', ['展示台', '产品'])
    ]
  },
  {
    id: 'music',
    label: '音乐',
    triggers: ['音乐', '唱歌', '歌曲', '乐器', '吉他', '钢琴', '小提琴', '架子鼓', '演唱会', '乐队', '唱片', 'music', 'song', 'concert', 'guitar', 'piano'],
    visuals: [
      v('弹吉他', 'playing guitar', ['吉他']),
      v('弹钢琴', 'piano keys playing', ['钢琴', '琴键']),
      v('演唱会', 'concert crowd lights', ['演唱会', '舞台', '荧光棒']),
      v('录音棚', 'recording studio microphone', ['录音', '麦克风']),
      v('黑胶唱片', 'vinyl record player', ['唱片', '黑胶'])
    ]
  },
  {
    id: 'art',
    label: '艺术 / 展览',
    triggers: ['画画', '绘画', '画家', '艺术', '美术', '展览', '画展', '博物馆', '美术馆', '雕塑', '手工', 'painting', 'museum', 'gallery', 'exhibition', 'drawing'],
    visuals: [
      v('画笔作画', 'painting on canvas brush', ['画笔', '画布', '颜料']),
      v('美术馆', 'art gallery visitors', ['美术馆', '画展', '展厅']),
      v('博物馆', 'museum exhibits', ['博物馆', '展品', '文物']),
      v('素描', 'sketching drawing pencil', ['素描', '铅笔'])
    ]
  },
  // ── 科普 ──
  {
    id: 'astronomy',
    label: '宇宙 / 天文',
    triggers: [
      '宇宙', '黑洞', '星系', '银河', '银河系', '恒星', '行星', '太阳系', '星云', '超新星', '天文', '望远镜', '光年', '大爆炸', '暗物质', '星空', '星球',
      'universe', 'black hole', 'galaxy', 'milky way', 'nebula', 'telescope', 'planet', 'planets', 'supernova', 'big bang', 'astronomy', 'cosmos'
    ],
    visuals: [
      v('黑洞', 'black hole animation', ['黑洞', '吸积盘']),
      v('旋转的星系', 'spiral galaxy', ['星系', '漩涡星系']),
      v('星云', 'nebula in space', ['星云']),
      v('天文望远镜', 'observatory telescope at night', ['望远镜', '天文台']),
      v('太阳系行星', 'solar system planets', ['行星', '太阳系', '土星', '木星']),
      v('银河延时', 'milky way timelapse', ['银河', '星空'])
    ]
  },
  {
    id: 'physics',
    label: '物理',
    triggers: ['物理', '物理学', '量子', '原子', '粒子', '光速', '相对论', '电磁', '磁场', '激光', '核聚变', 'physics', 'quantum', 'atom', 'particle', 'laser', 'relativity'],
    visuals: [
      v('原子模型', 'atom model animation', ['原子', '电子', '原子核']),
      v('粒子对撞机', 'particle accelerator', ['粒子', '对撞机']),
      v('激光', 'laser beam lab', ['激光', '光束']),
      v('物理实验', 'physics experiment lab', ['实验', '仪器'])
    ]
  },
  {
    id: 'chemistry',
    label: '化学',
    triggers: ['化学', '分子', '化学反应', '试管', '烧杯', '化合物', '溶液', '实验室', 'chemistry', 'molecule', 'test tube', 'laboratory'],
    visuals: [
      v('试管烧杯', 'chemistry lab test tubes', ['试管', '烧杯', '实验室']),
      v('化学反应', 'chemical reaction bubbling', ['冒泡', '变色']),
      v('分子结构', 'molecule structure animation', ['分子']),
      v('滴管滴液', 'pipette dropping liquid', ['滴管', '液体'])
    ]
  },
  {
    id: 'biology',
    label: '生物 / 生命科学',
    triggers: ['细胞', 'dna', '基因', '进化', '生物', '微生物', '细菌', '显微镜', '蛋白质', '生命科学', '克隆', 'cell biology', 'gene', 'genes', 'evolution', 'bacteria', 'microscope', 'biology'],
    visuals: [
      v('细胞分裂', 'cell division under microscope', ['细胞']),
      v('DNA 双螺旋', 'dna double helix animation', ['dna', '基因', '螺旋']),
      v('显微镜下的细菌', 'bacteria under microscope', ['细菌', '微生物', '显微镜']),
      v('研究员做实验', 'scientist working in lab', ['科学家', '研究员', '实验室'])
    ]
  },
  {
    id: 'body',
    // 标题只写「人体」：「大脑」「心脏」是点名的器官，不能当成泛泛提了一句人体（不然讲大脑会联想到心跳、血管）
    label: '人体',
    triggers: ['大脑', '神经', '神经元', '心脏', '血液', '血管', '肌肉', '骨骼', '人体', '器官', '免疫', '激素', '多巴胺', '肠道', '新陈代谢', 'brain', 'neurons', 'heart', 'immune', 'dopamine', 'anatomy'],
    visuals: [
      v('大脑神经元', 'brain neurons animation', ['大脑', '神经', '神经元']),
      v('心跳', 'beating heart animation', ['心脏', '心跳']),
      v('血管', 'blood vessels animation', ['血管', '血液', '红细胞']),
      v('人体结构', 'human anatomy 3d', ['人体', '骨骼', '肌肉'])
    ]
  },
  {
    id: 'wildlife',
    label: '动物',
    triggers: [
      '动物', '野生动物', '狮子', '老虎', '大象', '熊猫', '长颈鹿', '猴子', '鲸鱼', '鲨鱼', '海豚', '企鹅', '鸟类', '昆虫', '蜜蜂', '蚂蚁', '蝴蝶', '恐龙',
      'animals', 'wildlife', 'lion', 'elephant', 'panda', 'whale', 'shark', 'dolphin', 'penguin', 'insect', 'bees', 'dinosaur'
    ],
    visuals: [
      v('草原动物', 'wildlife on savanna', ['草原', '狮子', '斑马', '羚羊']),
      v('鸟群', 'flock of birds flying', ['鸟', '鸟群']),
      v('海底鱼群', 'school of fish underwater', ['鱼群', '海底']),
      v('昆虫微距', 'insect macro', ['昆虫', '蜜蜂', '蚂蚁', '蝴蝶']),
      v('熊猫', 'giant panda eating bamboo', ['熊猫']),
      v('鲸鱼', 'whale in ocean', ['鲸鱼', '鲸']),
      v('恐龙', 'dinosaur animation', ['恐龙', '化石'])
    ]
  },
  {
    id: 'ocean',
    label: '海洋',
    triggers: ['海洋', '深海', '海底', '珊瑚', '珊瑚礁', '海洋生物', 'deep sea', 'coral reef', 'marine life'],
    visuals: [v('珊瑚礁', 'coral reef underwater', ['珊瑚', '海底']), v('深海生物', 'deep sea creatures', ['深海', '水母']), v('海面航拍', 'ocean surface aerial', ['海面', '海洋'])]
  },
  {
    id: 'plants',
    label: '植物',
    triggers: ['植物', '鲜花', '开花', '花朵', '花开', '花园', '花海', '种子', '发芽', '光合作用', '树叶', '叶子', '多肉', 'flower', 'flowers', 'photosynthesis', 'garden'],
    visuals: [
      v('种子发芽延时', 'seed germination timelapse', ['种子', '发芽', '嫩芽']),
      v('花开延时', 'flower blooming timelapse', ['开花', '花朵', '花瓣']),
      v('叶子特写', 'green leaf macro', ['叶子', '树叶', '叶脉']),
      v('花园', 'flower garden', ['花园', '花海'])
    ]
  },
  {
    id: 'earth',
    label: '地球 / 地质',
    triggers: ['地球', '火山', '地质', '板块', '岩石', '沙漠', '冰川', '极地', '南极', '北极', '地壳', 'earth', 'volcano', 'glacier', 'antarctica', 'arctic'],
    visuals: [
      v('火山喷发', 'volcano eruption lava', ['火山', '岩浆']),
      v('沙漠沙丘', 'desert sand dunes', ['沙漠', '沙丘']),
      v('太空看地球', 'earth rotating from space', ['地球']),
      v('冰川', 'glacier ice', ['冰川', '冰山']),
      v('峡谷岩层', 'canyon rock layers', ['峡谷', '岩石', '岩层'])
    ]
  },
  {
    id: 'math',
    label: '数学',
    triggers: ['数学', '公式', '方程', '几何', '概率', '微积分', '函数', '定理', '算术', 'math', 'mathematics', 'equation', 'geometry', 'probability'],
    visuals: [v('黑板上的公式', 'math equations on chalkboard', ['公式', '黑板', '方程']), v('几何图形', 'geometry shapes animation', ['几何', '图形']), v('计算', 'calculator and notes', ['计算器', '演算'])]
  },
  {
    id: 'mind',
    label: '心理',
    triggers: ['心理', '心理学', '抑郁', '内耗', '拖延', '自律', '记忆', '做梦', '梦境', '潜意识', '冥想', '专注', '注意力', 'psychology', 'anxiety', 'memory', 'meditation'],
    visuals: [
      v('若有所思', 'person thinking pensive', ['思考', '发呆', '沉思']),
      v('抱头焦虑', 'stressed person head in hands', ['焦虑', '抱头']),
      v('冥想', 'meditation calm', ['冥想', '打坐']),
      v('梦境', 'dreamy surreal clouds', ['梦境']),
      v('专注工作', 'focused person working', ['专注'])
    ]
  },
  {
    id: 'ancient',
    label: '古代 / 文明',
    triggers: ['古代', '古人', '皇帝', '王朝', '朝代', '古罗马', '罗马帝国', '古埃及', '金字塔', '古希腊', '长城', '故宫', '兵马俑', '文明', '遗址', '考古', 'ancient', 'pyramid', 'pyramids', 'roman empire', 'ancient egypt', 'archaeology'],
    visuals: [
      v('古代遗址', 'ancient ruins', ['遗址', '废墟', '古迹']),
      v('金字塔', 'pyramids of giza', ['金字塔']),
      v('长城', 'great wall of china', ['长城']),
      v('博物馆文物', 'museum ancient artifacts', ['文物', '青铜器', '陶器']),
      v('故宫', 'forbidden city palace', ['故宫', '宫殿'])
    ]
  }
]

/** 全部题材（新闻 / 历史 / 财经在前，生活 / 科普 / 科技在后） */
export const FOOTAGE_TOPICS: readonly FootageTopic[] = [...NEWS_TOPICS, ...LIFE_TOPICS]

/** 形容词 / 情绪 → 画面（「繁荣」「萧条」这种词拿去直接搜，回来的多半是讲解视频） */
export const FOOTAGE_MOODS: readonly FootageTopic[] = [
  { id: 'boom', label: '繁荣', triggers: ['繁荣', '兴旺', '发达', '黄金时代', '盛世', '暴富', 'boom', 'prosperity', 'golden age'], visuals: [v('热闹的街市', 'busy crowded street'), v('建设热潮', 'construction boom'), v('烟花庆典', 'fireworks celebration')] },
  { id: 'decline', label: '萧条 / 衰落', triggers: ['萧条', '衰落', '没落', '凋敝', '冷清', '荒废', '衰败', 'decline', 'desolate', 'abandoned'], visuals: [v('空荡的街道', 'empty streets'), v('关门的店铺', 'closed shops boarded up'), v('废弃工厂', 'abandoned factory')] },
  { id: 'panic', label: '恐慌 / 混乱', triggers: ['恐慌', '混乱', '慌乱', '崩溃', '抢购', '踩踏', 'panic', 'chaos', 'stampede'], visuals: [v('惊慌的人群', 'panic crowd'), v('挤兑的人群', 'bank run crowd'), v('抢购', 'panic buying')] },
  { id: 'tension', label: '紧张 / 对峙', triggers: ['紧张', '对峙', '剑拔弩张', '一触即发', '僵局', '危急', 'tension', 'standoff', 'tense'], visuals: [v('对峙的士兵', 'soldiers standoff'), v('紧张的会议', 'tense meeting'), v('警报', 'alarm siren')] },
  { id: 'triumph', label: '胜利 / 庆祝', triggers: ['胜利', '庆祝', '欢呼', '凯旋', '狂欢', 'victory', 'celebration', 'cheering', 'triumph'], visuals: [v('欢呼的人群', 'cheering crowd'), v('彩带游行', 'ticker tape parade'), v('胜利庆典', 'victory celebration')] },
  { id: 'grief', label: '悲伤 / 哀悼', triggers: ['悲伤', '哀悼', '沉痛', '悼念', '默哀', '痛失', 'grief', 'mourning', 'tragedy'], visuals: [v('送葬队伍', 'funeral procession'), v('哀悼的人群', 'mourning crowd'), v('烛光悼念', 'candlelight vigil')] },
  { id: 'poverty', label: '贫穷 / 艰难', triggers: ['贫穷', '贫困', '困苦', '艰难', '饥饿', '流离失所', '无家可归', 'poverty', 'poor', 'hunger', 'homeless'], visuals: [v('贫民窟', 'slum poverty'), v('救济粮队伍', 'breadline'), v('无家可归者', 'homeless people')] },
  { id: 'wealth', label: '富有 / 奢华', triggers: ['富有', '奢华', '富豪', '巨富', '奢侈', '豪宅', 'wealth', 'luxury', 'rich', 'billionaire'], visuals: [v('豪宅', 'luxury mansion'), v('游艇', 'yacht'), v('香槟派对', 'champagne party')] },
  { id: 'busy', label: '忙碌 / 高效', triggers: ['忙碌', '高效', '加班', '内卷', '快节奏', 'busy', 'hustle', 'overtime'], visuals: [v('忙碌的办公室', 'busy office'), v('早高峰人潮', 'rush hour commuters'), v('深夜加班', 'office at night')] },
  { id: 'lonely', label: '孤独', triggers: ['孤独', '寂寞', '孤单', '独自', 'lonely', 'loneliness', 'alone'], visuals: [v('空街上的背影', 'lone person empty street'), v('窗前的剪影', 'silhouette at window')] },
  { id: 'grand', label: '宏伟 / 辉煌', triggers: ['宏伟', '辉煌', '壮观', '史诗', '震撼', 'epic', 'magnificent'], visuals: [v('宏大的建筑', 'monumental architecture'), v('盛大阅兵', 'grand military parade'), v('城市航拍', 'aerial city')] },
  { id: 'future', label: '未来感', triggers: ['科幻', '未来感', '未来科技', '颠覆性', '革命性', '科技感', 'futuristic', 'revolutionary'], visuals: [v('未来城市', 'futuristic city'), v('机器人', 'robots'), v('霓虹科技感', 'neon technology', ['霓虹', '科技感'])] },
  // ── 生活类的情绪 / 质感词（vlog、美妆、情感、口播都常用） ──
  {
    id: 'cozy',
    label: '治愈 / 温馨',
    triggers: ['治愈', '温馨', '温暖', '舒服', '惬意', '松弛感', '慢生活', '岁月静好', 'cozy', 'peaceful', 'healing'],
    visuals: [v('暖光房间', 'warm cozy room lamp light', ['暖光', '温馨', '暖色']), v('窗边阳光', 'sunlight through window', ['阳光', '窗边']), v('热饮冒气', 'steaming hot drink cup', ['热饮', '冒着热气'])]
  },
  { id: 'romantic', label: '浪漫', triggers: ['浪漫', '甜蜜', '心动', 'romantic', 'romance'], visuals: [v('烛光', 'candlelight dinner', ['烛光', '蜡烛']), v('情侣剪影', 'couple silhouette at sunset', ['剪影']), v('玫瑰花束', 'bouquet of roses', ['玫瑰', '花束'])] },
  {
    id: 'relax',
    label: '放松 / 悠闲',
    triggers: ['放松一下', '放松心情', '放松下来', '休闲', '悠闲', '躺平', '发呆', 'chill'],
    visuals: [v('躺椅', 'lounge chair by the pool', ['躺椅', '躺着']), v('泡澡', 'bubble bath', ['泡澡', '浴缸']), v('吊床', 'hammock by the beach', ['吊床'])]
  },
  {
    id: 'stress',
    label: '焦虑 / 压力',
    triggers: ['焦虑', '压力大', '压力山大', '有压力', '烦躁', '内耗', 'emo', '心累', '扛不住', 'stress', 'stressed', 'burnout'],
    visuals: [v('揉太阳穴', 'stressed person rubbing temples', ['揉太阳穴', '头疼']), v('凌乱的桌面', 'messy desk paperwork', ['凌乱', '一堆文件']), v('雨夜窗边', 'rainy window at night', ['雨夜'])]
  },
  { id: 'happy', label: '开心 / 兴奋', triggers: ['开心', '快乐', '高兴', '兴奋', '激动', '哈哈', '幸福', 'happy', 'excited', 'joy'], visuals: [v('大笑', 'people laughing together', ['大笑', '笑容']), v('欢呼跳跃', 'jumping with joy', ['跳起来', '欢呼']), v('碰杯', 'friends cheers toast', ['碰杯', '干杯'])] },
  { id: 'surprise', label: '惊讶 / 震惊', triggers: ['惊讶', '震惊', '没想到', '离谱', '吃惊', '居然', '竟然', 'shocked', 'surprised', 'wow'], visuals: [v('惊讶的表情', 'surprised face reaction', ['惊讶', '张大嘴']), v('捂嘴', 'shocked hand over mouth', ['捂嘴'])] },
  {
    id: 'nostalgia',
    label: '怀旧 / 复古',
    triggers: ['怀旧', '复古', '回忆', '小时候', '青春', '老照片', '年代感', 'nostalgia', 'retro', 'vintage'],
    visuals: [v('老照片', 'old family photos', ['老照片', '相册']), v('胶片质感', 'vintage film look', ['胶片', '复古']), v('磁带收音机', 'cassette tape retro', ['磁带', '收音机'])]
  },
  { id: 'fresh', label: '清新 / 简约', triggers: ['清新', '干净', '简约', '极简', '清爽', 'minimal', 'minimalist'], visuals: [v('极简白色空间', 'minimalist white interior', ['极简', '简约', '白色']), v('清晨露珠', 'morning dew drops on leaves', ['露珠']), v('绿植', 'green plants fresh', ['绿植'])] },
  { id: 'premium', label: '高级感 / 质感', triggers: ['高级感', '质感', '精致', '高端', '奢侈品', 'premium', 'elegant'], visuals: [v('产品微距', 'product macro shot', ['微距', '细节', '质感']), v('黑底产品', 'product on black background', ['黑色背景']), v('金色光泽', 'gold luxury texture', ['金色', '光泽'])] },
  // 不认「累了」：「积累了」里就有
  { id: 'tired', label: '疲惫', triggers: ['好累', '太累', '很累', '累死', '疲惫', '好困', '犯困', '没精神', 'tired', 'exhausted', 'sleepy'], visuals: [v('打哈欠', 'yawning tired person', ['哈欠']), v('趴在桌上', 'tired head on desk', ['趴在桌上'])] },
  { id: 'effort', label: '努力 / 坚持', triggers: ['努力', '坚持', '奋斗', '拼搏', '逆袭', 'hard work'], visuals: [v('深夜亮着的灯', 'working late at night', ['深夜', '加班']), v('冲刺', 'running sprint', ['冲刺']), v('登顶', 'reaching mountain summit', ['登顶', '山顶'])] }
]

/**
 * 地区词 → 检索词里带的地名（台词里说「美国」「成都」，检索词也要带上，不然搜回来是别处的画面）。
 * [规则, 英文, 中文]；城市排在国家前面（先命中的算）。
 */
const REGIONS: Array<[RegExp, string, string]> = [
  [/华盛顿|washington/i, 'washington', '华盛顿'],
  [/纽约|new york/i, 'new york', '纽约'],
  [/芝加哥|chicago/i, 'chicago', '芝加哥'],
  [/伦敦|london/i, 'london', '伦敦'],
  [/巴黎|paris/i, 'paris', '巴黎'],
  [/柏林|berlin/i, 'berlin', '柏林'],
  [/莫斯科|moscow/i, 'moscow', '莫斯科'],
  [/东京|tokyo/i, 'tokyo', '东京'],
  [/首尔|seoul/i, 'seoul', '首尔'],
  [/曼谷|bangkok/i, 'bangkok', '曼谷'],
  [/新加坡|singapore/i, 'singapore', '新加坡'],
  [/上海|shanghai/i, 'shanghai', '上海'],
  [/北京|beijing/i, 'beijing', '北京'],
  [/香港|hong kong/i, 'hong kong', '香港'],
  [/成都|chengdu/i, 'chengdu', '成都'],
  [/重庆|chongqing/i, 'chongqing', '重庆'],
  [/广州|guangzhou/i, 'guangzhou', '广州'],
  [/深圳|shenzhen/i, 'shenzhen', '深圳'],
  [/杭州|hangzhou/i, 'hangzhou', '杭州'],
  [/西安|xi'?an\b/i, 'xian', '西安'],
  [/南京|nanjing/i, 'nanjing', '南京'],
  [/苏州|suzhou/i, 'suzhou', '苏州'],
  [/厦门|xiamen/i, 'xiamen', '厦门'],
  [/青岛|qingdao/i, 'qingdao', '青岛'],
  // 不认「大理」两个字：「大理石台面」会被当成云南
  [/大理古城|洱海|丽江|云南|yunnan/i, 'yunnan', '云南'],
  [/西藏|拉萨|tibet/i, 'tibet', '西藏'],
  [/新疆|xinjiang/i, 'xinjiang', '新疆'],
  [/三亚|海南|hainan/i, 'hainan', '海南'],
  [/美国|美利坚|\busa\b|\bamerica\b|american/i, 'america', '美国'],
  [/英国|britain|\buk\b|british/i, 'britain', '英国'],
  [/德国|germany|german/i, 'germany', '德国'],
  [/法国|france|french/i, 'france', '法国'],
  [/意大利|italy|italian/i, 'italy', '意大利'],
  [/西班牙|spain|spanish/i, 'spain', '西班牙'],
  [/瑞士|switzerland|swiss/i, 'switzerland', '瑞士'],
  [/冰岛|iceland/i, 'iceland', '冰岛'],
  [/苏联|soviet|ussr/i, 'soviet', '苏联'],
  [/俄罗斯|russia/i, 'russia', '俄罗斯'],
  [/日本|japan|japanese/i, 'japan', '日本'],
  [/韩国|korea|korean/i, 'korea', '韩国'],
  [/泰国|thailand|thai\b/i, 'thailand', '泰国'],
  [/印度|india|indian/i, 'india', '印度'],
  [/埃及|egypt/i, 'egypt', '埃及'],
  [/澳大利亚|澳洲|australia/i, 'australia', '澳大利亚'],
  [/加拿大|canada/i, 'canada', '加拿大'],
  [/中国|china|chinese/i, 'china', '中国'],
  [/欧洲|europe/i, 'europe', '欧洲']
]

/** 只当「年代」用、本身不是画面的词：这些不进检索词的主体 */
const ERA_WORDS: Array<[RegExp, string]> = [
  [/一战|第一次世界大战|world war i\b|ww1|wwi\b/i, '1910s'],
  [/二战|第二次世界大战|world war ii|ww2|wwii/i, '1940s'],
  [/大萧条|great depression/i, '1930s'],
  [/冷战|cold war/i, '1960s'],
  [/民国/, '1930s']
]

const CN_NUM: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }

/** 台词里的年代：1933年 / 1930s / 1930年代 / 三十年代 / 30年代 → 1930s（只认 1850–2099） */
export function eraOf(text: string): string | undefined {
  const year = /(18[5-9]\d|19\d\d|20\d\d)\s*(?:年|s\b|'s\b|年代)/i.exec(text) ?? /\b(18[5-9]\d|19\d\d|20\d\d)\b/.exec(text)
  if (year?.[1]) return `${year[1].slice(0, 3)}0s`
  const decade = /([二三四五六七八九])十年代|(?<!\d)([2-9])0\s*年代/.exec(text)
  if (decade) {
    const n = decade[1] ? CN_NUM[decade[1]] ?? 0 : Number(decade[2])
    // 「三十年代」没说世纪：默认 20 世纪
    if (n >= 2 && n <= 9) return `19${n}0s`
  }
  for (const [pattern, era] of ERA_WORDS) if (pattern.test(text)) return era
  return undefined
}

/** 这个年代的影像多半是档案片：检索词加 newsreel / archival footage */
export function isArchivalEra(era: string | undefined): boolean {
  if (!era) return false
  const year = Number(era.slice(0, 4))
  return Number.isFinite(year) && year < 1990
}

const LATIN = /[a-z]/i
const escapeRe = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** 英文触发词的整词正则（素材库匹配时一句话要对几十个题材，别每次现编） */
const WORD_RE = new Map<string, RegExp>()

/** 触发词在不在文本里：中文按子串；英文按整词（不然 "ai" 会命中 "said"、"fed" 命中 "fedora"） */
function hasTrigger(text: string, lower: string, trigger: string): boolean {
  if (!LATIN.test(trigger)) return text.includes(trigger)
  const key = trigger.toLowerCase()
  let re = WORD_RE.get(key)
  if (!re) {
    re = new RegExp(`(^|[^a-z0-9])${escapeRe(key)}($|[^a-z0-9])`)
    WORD_RE.set(key, re)
  }
  return re.test(lower)
}

export type TopicHit = {
  id: string
  label: string
  /** 台词里命中的第一个词 */
  hit: string
  /** 命中的全部词 */
  hits: string[]
  /** 点名了这个题材里的具体东西（口红、拉花、猫、就职）：这些画面排在最前 */
  pinned: FootageVisual[]
  /** 联想画面（点名的排前） */
  visuals: FootageVisual[]
}

export type FootageExpansion = {
  /** 命中的题材（按优先级），带联想画面 */
  topics: TopicHit[]
  /** 命中的情绪 / 形容词 */
  moods: TopicHit[]
  era?: string
  region?: string
  /** 联想出来的英文检索词（不含原检索词，去过重） */
  queries: string[]
  /** 同一批检索词的中文说法（和 queries 一一对应）：B 站、国内平台按中文搜 */
  zhQueries: string[]
  /**
   * queries 里的旁支：照样去搜（多拿同题材的画面），但模型没写检索词时不拿它们当本题（见 footageFinder.needQueries）。
   * - 点名的那样东西以外的同题材画面：台词说了口红，粉底、眼影盘是旁支；说了黑洞，星系、星云是旁支；
   * - 情绪画面（台词里也有题材时）。
   * 没点名画面的题材不算旁支：「特斯拉」「英伟达」不在题材名里、也不对应哪个画面，但就是在讲这个题材。
   */
  sideQueries: string[]
  /** 在字幕 / 章节里找对应时刻用的英文词（联想画面里的实词） */
  keywords: string[]
}

/** 拼检索词时不要的虚词 */
const QUERY_NOISE = new Set(['footage', 'video', 'videos', 'clip', 'the', 'a', 'of'])

/** 点名的词指的是不是这个画面：中文对画面名和常见叫法，英文按整词对英文检索词（"ai" 不能算进 "chair"） */
function visualNamed(visual: FootageVisual, hit: string): boolean {
  if (LATIN.test(hit) && !/[\u3400-\u9fff]/.test(hit)) return hasTrigger(visual.en, visual.en.toLowerCase(), hit)
  return visual.zh.includes(hit) || Boolean(visual.syn?.some((word) => word === hit || word.includes(hit)))
}

function matchList(list: readonly FootageTopic[], text: string, lower: string): TopicHit[] {
  const out: TopicHit[] = []
  for (const topic of list) {
    const hits = topic.triggers.filter((trigger) => hasTrigger(text, lower, trigger))
    const first = hits[0]
    if (!first) continue
    /**
     * 台词点名的那个画面排前面：「就职」→ 总统就职典礼、「崩盘」→ 股市崩盘的人群、「拉花」→ 拉花、「猫」→ 猫咪特写。
     * 题材名本身（「股市」「演讲」「咖啡」）不算点名，不然随口提一句股市就先给崩盘画面。
     */
    const named = hits.filter((hit) => !topic.label.includes(hit))
    const pinned = topic.visuals.filter((visual) => named.some((hit) => visualNamed(visual, hit)))
    const visuals = pinned.length ? [...pinned, ...topic.visuals.filter((visual) => !pinned.includes(visual))] : [...topic.visuals]
    out.push({ id: topic.id, label: topic.label, hit: first, hits, pinned, visuals })
  }
  return out
}

/**
 * 一句台词 / 一组关键词 → 联想画面和英文检索词。
 *
 * 检索词怎么拼：每个命中的题材取前 perTopic 个画面（一个检索词只讲一件事），档案年代加年代 + newsreel，
 * 台词里有地名就带上（「1930s america breadline」比「breadline」准得多）。情绪词排在题材后面。
 */
export function expandFootageQuery(text: string, options: { max?: number; perTopic?: number; era?: string; region?: string } = {}): FootageExpansion {
  const source = String(text ?? '')
  const lower = source.toLowerCase()
  const max = Math.max(0, Math.min(12, options.max ?? 6))
  // 只命中一个题材时多给几条（「金融」→ 华尔街、交易所、交易大厅）；命中几个时按轮次每个题材先出一条，max 封顶
  const perTopic = Math.max(1, Math.min(4, options.perTopic ?? 3))
  // 点名了具体东西的题材排前面（「晚上围着篝火」先出篝火，不先出城市夜景），同档按词库顺序
  const pinnedFirst = (list: TopicHit[]): TopicHit[] => [...list.filter((item) => item.pinned.length), ...list.filter((item) => !item.pinned.length)]
  const topics = pinnedFirst(matchList(FOOTAGE_TOPICS, source, lower))
  const moods = pinnedFirst(matchList(FOOTAGE_MOODS, source, lower))
  const era = options.era ?? eraOf(source)
  const regionHit = REGIONS.find(([pattern]) => pattern.test(source))
  const region = options.region ?? regionHit?.[1]
  const regionZh = options.region ? REGIONS.find(([, en]) => en === options.region)?.[2] : regionHit?.[2]
  const archival = isArchivalEra(era)
  const queries: string[] = []
  const zhQueries: string[] = []
  const seen = new Set<string>()
  const push = (query: string, zh: string): void => {
    const clean = query.replace(/\s+/g, ' ').trim()
    const key = clean.toLowerCase()
    if (!clean || seen.has(key) || queries.length >= max) return
    seen.add(key)
    queries.push(clean)
    zhQueries.push(zh.replace(/\s+/g, ' ').trim())
  }
  const decorate = (visual: FootageVisual, index: number): [string, string] => {
    const parts = [archival && era ? era : '', region && !visual.en.includes(region) ? region : '', visual.en]
    // 档案年代：每个题材的第一条再加 newsreel（YouTube 上的档案片标题里常带这个词）
    if (archival && index === 0 && !/newsreel|footage|archival/.test(visual.en)) parts.push('newsreel')
    const zh = [archival && era ? `${era.slice(0, 4)}年代` : '', regionZh && !visual.zh.includes(regionZh) ? regionZh : '', visual.zh, archival && index === 0 ? '老影像' : '']
    return [parts.filter(Boolean).join(' '), zh.filter(Boolean).join(' ')]
  }
  /**
   * ① 台词点名的画面先出（各题材轮流）：「用 AI 写代码搭网站」先出代码、敲代码、网页，
   * 不先出 AI 题材里没被点名的人形机器人。年代 / newsreel 的装饰按画面在本题材里的位置算，和②一致。
   */
  const sideQueries: string[] = []
  for (let round = 0; round < perTopic; round += 1) {
    for (const topic of topics) {
      const visual = topic.pinned[round]
      if (visual) push(...decorate(visual, topic.visuals.indexOf(visual)))
    }
  }
  // ② 再每个题材出一条（覆盖面优先），按轮次补第二条…（点名过的已经出过，去重跳过）
  for (let round = 0; round < perTopic; round += 1) {
    for (const topic of [...topics, ...moods]) {
      const visual = topic.visuals[round]
      if (!visual) continue
      const before = queries.length
      push(...decorate(visual, round))
      if (queries.length === before) continue
      // 旁支：情绪画面；点名了别的东西的题材里没被点名的画面
      if (moods.includes(topic) || (topic.pinned.length && !topic.pinned.includes(visual))) sideQueries.push(queries[queries.length - 1] as string)
    }
  }
  const keywords = [
    ...new Set(
      [...topics, ...moods]
        .flatMap((topic) => topic.visuals.slice(0, 4))
        .flatMap((visual) => visual.en.toLowerCase().split(/\s+/))
        .filter((word) => word.length >= 4 && !QUERY_NOISE.has(word))
    )
  ].slice(0, 16)
  return { topics, moods, ...(era ? { era } : {}), ...(region ? { region } : {}), queries, zhQueries, sideQueries, keywords }
}

/** 给模型 / 用户看的一行说明：「金融 → 交易所大厅、华尔街街景…」 */
export function describeExpansion(expansion: FootageExpansion, maxPerTopic = 4): string[] {
  return [...expansion.topics, ...expansion.moods].map(
    (topic) => `${topic.label}（「${topic.hit}」）→ ${topic.visuals.slice(0, maxPerTopic).map((item) => item.zh).join('、')}`
  )
}

// ── 中文侧：素材库按画面描述配台词（plan_visual_edit / suggest_broll） ──────────────────

const ALL_TOPICS: readonly FootageTopic[] = [...FOOTAGE_TOPICS, ...FOOTAGE_MOODS]
const TOPIC_BY_ID = new Map(ALL_TOPICS.map((topic) => [topic.id, topic]))

/** 对中文画面描述用的规范化：全角转半角、小写、去空白和标点 */
export const normZh = (text: string): string =>
  String(text ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]/gu, '')

function uniqueNorm(words: Array<string | undefined>): string[] {
  return [...new Set(words.map((word) => normZh(word ?? '')).filter(Boolean))]
}

/**
 * 画面描述里几乎每条都会顺带写到的词（看图模型被要求写光线、色调、人物）：拿它们认题材，
 * 「温馨」「穿搭」会和一半的素材对上。只在认题材时跳过，台词点名这样东西时照样认。
 */
const DESC_IGNORE = new Set(['衣服', '皮肤', '头发', '妆容', '阳光', '灯光', '暖色', '镜子', '屏幕', '手机屏幕', '桌面', '白色', '细节', '质感'])

/** 一个题材在画面描述里会以什么字样出现：中文触发词 + 画面名 + 常见叫法 */
const DESCRIPTION_WORDS = new Map<string, string[]>()
function descriptionWords(topic: FootageTopic): string[] {
  let words = DESCRIPTION_WORDS.get(topic.id)
  if (!words) {
    words = uniqueNorm([...topic.triggers.filter((word) => !LATIN.test(word)), ...topic.visuals.flatMap((visual) => [visual.zh, ...(visual.syn ?? [])])]).filter(
      (word) => !DESC_IGNORE.has(word)
    )
    DESCRIPTION_WORDS.set(topic.id, words)
  }
  return words
}

/**
 * 点名的词在这个画面上的叫法：词就是这样东西（syn 里有它、画面名就是它）→ 这样东西的全部叫法（口红 → 唇膏、唇釉、嘴唇）；
 * 只是带了这个字（「猫」之于「猫粮」「撸猫」）→ 只要带它的那几个词，不把「食盆」「抚摸」也算进来。
 */
function namedTerms(visual: FootageVisual, hit: string): string[] {
  if (visual.zh === hit || visual.syn?.includes(hit)) return [visual.zh, ...(visual.syn ?? [])]
  return [visual.zh, ...(visual.syn ?? [])].filter((word) => word.includes(hit))
}

export type ZhAssoc = {
  id: string
  label: string
  /** 点名了这个题材里的具体东西（口红、拉花、猫）：配素材只认这几样；只提了题材（「护肤」「咖啡」「金融」）就整个题材都算 */
  specific: boolean
  /** 台词里命中的词 */
  hits: string[]
  /** 去画面描述里找的中文词（已规范化） */
  terms: string[]
}

/** 一句台词的中文联想：命中了哪些题材、要在画面描述里找哪些词 */
export function associateZh(text: string): ZhAssoc[] {
  const source = String(text ?? '')
  const lower = source.toLowerCase()
  return [...matchList(FOOTAGE_TOPICS, source, lower), ...matchList(FOOTAGE_MOODS, source, lower)].map((hit) => {
    const topic = TOPIC_BY_ID.get(hit.id) as FootageTopic
    const named = hit.hits.filter((word) => !hit.label.includes(word) && /[\u3400-\u9fff]/.test(word))
    const specific = hit.pinned.length > 0
    const terms = !specific
      ? descriptionWords(topic)
      : named.length
        ? uniqueNorm([...named, ...hit.pinned.flatMap((visual) => named.flatMap((word) => namedTerms(visual, word)))])
        : // 英文台词点名（lipstick）：画面描述是中文，用点中的那几个画面的叫法
        uniqueNorm(hit.pinned.flatMap((visual) => [visual.zh, ...(visual.syn ?? [])]))
    return { id: hit.id, label: hit.label, specific, hits: hit.hits, terms }
  })
}

/** 一段画面描述（也可以带上文件夹名）里出现了哪些题材：中文按子串找触发词 / 画面名 / 常见叫法，英文按整词找触发词 */
export function topicsInText(text: string): Set<string> {
  const source = String(text ?? '')
  const norm = normZh(source)
  const lower = source.toLowerCase()
  const out = new Set<string>()
  if (!norm) return out
  for (const topic of ALL_TOPICS) {
    if (descriptionWords(topic).some((word) => norm.includes(word)) || topic.triggers.some((word) => LATIN.test(word) && hasTrigger(source, lower, word))) {
      out.add(topic.id)
    }
  }
  return out
}

export type AssocMatch = {
  /**
   * 1：台词点名的那样东西，画面里有（「口红」↔「唇釉涂在嘴唇上」、「拉花」↔「拿铁上的拉花」）—— 和字面对上一样硬；
   * 2：台词只提了题材，画面是同一个题材的（「金融」↔「交易所大厅」、「我每天都要喝咖啡」↔「手冲咖啡」）；
   * 0：对不上。
   */
  tier: 0 | 1 | 2
  /**
   * 同题材但不是点名的那样东西（「口红」↔「化妆台」）：只当候选给模型挑，不自动配 ——
   * 「差不多」的素材（讲口红配一张化妆台）比不配还糟。
   */
  sameTopic: boolean
  label?: string
  /** 给模型看的联想路径：「口红 → 唇釉」「金融 → 交易所」 */
  via?: string
}

/** 台词的联想 vs 一条素材的画面描述（descTopics 不给就现算；同一批素材反复比时先算好传进来） */
export function assocMatch(quote: readonly ZhAssoc[], description: string, descTopics?: ReadonlySet<string>): AssocMatch {
  if (!quote.length || !description) return { tier: 0, sameTopic: false }
  const norm = normZh(description)
  const topics = descTopics ?? topicsInText(description)
  let generic: AssocMatch | undefined
  let same = false
  for (const item of quote) {
    const inTopic = topics.has(item.id)
    if (item.specific) {
      const term = item.terms.find((word) => norm.includes(word))
      if (term) {
        const said = item.hits.find((word) => /[\u3400-\u9fff]/.test(word) && !item.label.includes(word)) ?? item.hits[0] ?? item.label
        return { tier: 1, sameTopic: true, label: item.label, via: said === term ? said : `${said} → ${term}` }
      }
      if (inTopic) same = true
    } else if (inTopic && !generic) {
      const word = descriptionWords(TOPIC_BY_ID.get(item.id) as FootageTopic).find((entry) => norm.includes(entry))
      generic = { tier: 2, sameTopic: true, label: item.label, via: `${item.hits[0] ?? item.label} → ${word ?? item.label}` }
    }
  }
  return generic ?? { tier: 0, sameTopic: same }
}

// ── 题材预设里的联想示例 ──────────────────────────────────────────────

/** 题材预设（renderer/lib/genrePresets.ts 的 id）→ 这类片子最常用的联想题材 */
export const GENRE_TOPICS: Readonly<Record<string, readonly string[]>> = {
  beauty: ['skincare', 'makeup', 'cozy'],
  vlog: ['coffee', 'morning', 'travel', 'nature', 'citywalk'],
  finance: ['finance', 'stock', 'bank'],
  'finance-doc': ['finance', 'crisis', 'bank'],
  emotion: ['relationship', 'mind', 'cozy'],
  science: ['astronomy', 'biology', 'body', 'physics'],
  law: ['law', 'crime'],
  fashion: ['fashion', 'makeup'],
  food: ['food', 'cooking'],
  fitness: ['fitness', 'health'],
  reading: ['study', 'cozy'],
  career: ['office', 'busy'],
  parenting: ['parenting', 'life'],
  tech: ['phone', 'computer', 'coding', 'ai'],
  home: ['home', 'cozy'],
  pet: ['pet'],
  education: ['study', 'education']
}

/** 「护肤（精华 / 面霜 / 面膜）→ 滴管精华、面霜质地、敷面膜（serum dropper on skin / face cream texture swatch）」 */
export function genreAssocLines(genreId: string, max = 3): string[] {
  return (GENRE_TOPICS[genreId] ?? [])
    .slice(0, max)
    .map((id) => TOPIC_BY_ID.get(id))
    .filter((topic): topic is FootageTopic => Boolean(topic))
    .map((topic) => {
      const said = topic.triggers.filter((word) => !LATIN.test(word) && word !== topic.label).slice(0, 3)
      const visuals = topic.visuals.slice(0, 3)
      return `${topic.label}（${said.join(' / ')}）→ ${visuals.map((item) => item.zh).join('、')}（${visuals
        .slice(0, 2)
        .map((item) => item.en)
        .join(' / ')}）`
    })
}
