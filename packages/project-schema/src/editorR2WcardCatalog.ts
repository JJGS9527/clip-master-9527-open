/**
 * 律动图文 风格5「白卡讲解」（源自 ai-video-editor-claude-skill 的 Reels 讲解口播，按同一套视觉扩成完整的卡片库）：
 * 白色圆角卡、暖纸面、绿 ✓ / 红 ✗、粗黑体、轻弹入场；不用纸胶带、手写批注。
 * 编号在整片效果（fx-er2-s5）、视频效果（fx-er2-wcard-*）、动效窗口（er2-wcard-*）、贴纸（pk-er2-wcard-*）和编排工具（编排工具）之间共享。
 */
export const WCARD_EFFECT_ID = 'fx-er2-s5'

export type WcardGroup = 'open' | 'point' | 'list' | 'vs' | 'data' | 'proof' | 'end' | 'media'
export const WCARD_GROUPS: ReadonlyArray<readonly [WcardGroup, string]> = [
  ['open', '开场'],
  ['point', '观点'],
  ['list', '清单'],
  ['vs', '对比'],
  ['data', '数据'],
  ['proof', '证据'],
  ['end', '人物与结尾']
]

/**
 * [编号, 名字, 分组, 默认版式, 示例 title, 示例 items（分号分隔）, 示例 kicker, 示例 note]
 * items 的写法：清单里 ✓ / ✗ 开头标对错；数据写「名称=数值」；聊天写「谁:话」（我: 开头在右边）；评论写「昵称=评论」。
 */
export const WCARD_CARDS = [
  ['hook', '开场钩子', 'open', 'overlay', '你买的口红，**九成**都选错了色号', '', '口红选色课', ''],
  ['hook-q', '问题钩子', 'open', 'overlay', '为什么你涂口红会**显黑**？', '', '先问一个问题', ''],
  ['hook-num', '数字钩子', 'open', 'overlay', '的人都选错了口红色号', '90%', '一项调查', ''],
  ['hook-myth', '反常识钩子', 'open', 'overlay', '其实**哑光**才更显白', '', '', '口红越滋润越显白'],
  ['hook-you', '你是不是也', 'open', 'overlay', '涂完口红，整个人**更憔悴**了？', '', '你是不是也', ''],
  ['hook-warn', '警告钩子', 'open', 'overlay', '这三种口红**千万别买**', '', '注意', ''],
  ['hook-secret', '揭秘钩子', 'open', 'overlay', '柜姐不会告诉你的**选色秘诀**', '', '内部消息', ''],
  ['title', '章节标题', 'open', 'overlay', '三个**最常见**的误区', '', 'PART 2', ''],
  ['agenda', '本期目录', 'open', 'split', '这期讲三件事', '怎么看肤色;怎么试色;怎么选质地', '本期目录', ''],
  ['quote', '金句卡', 'point', 'split', '适合自己的，才是**最好的**', '', '', '— 小美'],
  ['key', '划重点', 'point', 'split', '试色一定要在**嘴唇上**', '', '划重点', '手背和嘴唇的颜色差很多'],
  ['triple', '三连短句', 'point', 'split', '', '不跟风;不囤货;不将就', '选口红三不', ''],
  ['keyword', '关键词放大', 'point', 'split', '哑光', '', '今天的关键词', '更显白、更持久'],
  ['define', '名词解释', 'point', 'split', '冷皮', '', '什么是', '手腕血管偏蓝紫，适合玫红、正红'],
  ['tip', '小贴士', 'point', 'split', '先涂一层润唇膏，口红更服帖', '', '小贴士', ''],
  ['insight', '一句话总结', 'point', 'split', '选口红，先看**肤色**再看流行', '', '一句话总结', ''],
  ['list', '对错清单', 'list', 'split', '', '✓ 在嘴唇上试色;✓ 自然光下看;✗ 在手背上试', '试色的正确方法', ''],
  ['steps', '编号步骤', 'list', 'split', '', '看血管颜色;嘴唇上试色;选哑光质地', '选口红三步', ''],
  ['points', '要点卡', 'list', 'split', '', '颜色看肤色;质地看场合;价格看预算', '三个要点', ''],
  ['checklist', '勾选清单', 'list', 'split', '', '带润唇膏;带卸妆棉;选自然光', '试色前准备', ''],
  ['rank', '排行榜', 'list', 'split', '', '豆沙色=4.9 分;砖红色=4.7 分;正红色=4.5 分', '最受欢迎色号', ''],
  ['grid', '四宫格', 'list', 'split', '', '冷皮;暖皮;中性皮;黄黑皮', '四种肤色', ''],
  ['tags', '关键词标签', 'list', 'split', '', '显白;不拔干;持久;不沾杯;平价;好上色', '大家最在意', ''],
  ['avoid', '避坑清单', 'list', 'split', '', '只看色卡;跟风网红色;在灯光下试', '避坑清单', ''],
  ['compare', '误区与真相', 'vs', 'split', '', '✗ 越贵的越好;✓ 适合的才好', '误区 VS 真相', ''],
  ['before', '以前 vs 现在', 'vs', 'split', '', '在手背上试色;在嘴唇上试色', '以前 VS 现在', ''],
  ['versus', 'A vs B 两栏', 'vs', 'split', '', '持久=高/中;滋润=低/高;显白=强/中', '哑光 VS 水光', ''],
  ['proscons', '优缺点', 'vs', 'split', '哑光口红', '✓ 显白;✓ 持久;✗ 容易拔干;✗ 显唇纹', '优点和缺点', ''],
  ['choice', '二选一', 'vs', 'split', '日常通勤选哪支？', '✓ 豆沙色;正红色', '二选一', ''],
  ['stat', '大数字', 'data', 'split', '的人都选错了色号', '90%', '一项调查', ''],
  ['ring', '百分比环', 'data', 'split', '的人选错过色号', '72%', '调查结果', ''],
  ['bars', '柱状对比', 'data', 'split', '', '豆沙色=46;砖红色=32;正红色=22', '最常买的色号（%）', ''],
  ['progress', '进度条', 'data', 'split', '', '持久度=80%;显白度=65%;滋润度=40%', '哑光口红评分', ''],
  ['price', '价格卡', 'data', 'split', '这支唇釉', '¥159;¥99', '限时价', '回购了五次'],
  ['timeline', '时间轴', 'data', 'split', '', '2019=入行做彩妆;2021=开了工作室;2024=开始做教程', '我的经历', ''],
  ['growth', '增长对比', 'data', 'split', '半年涨粉', '2万;10万', '涨粉记录', ''],
  ['share', '占比条', 'data', 'split', '', '豆沙=45%;砖红=30%;正红=25%', '色号占比', ''],
  ['date', '日期卡', 'data', 'split', '新品发售', '11.11', '记住这一天', '晚上 8 点开抢'],
  ['rating', '评分卡', 'data', 'split', '这支唇釉', '4.8', '用户评分', '2 万条评价'],
  ['shot', '截图标注卡', 'proof', 'split', '销量榜第一', '', '截图', ''],
  ['chat', '聊天记录', 'proof', 'split', '', '她:这个色号适合我吗？;我:你是暖皮，选砖红;她:买了，真的显白！', '粉丝私信', ''],
  ['comment', '评论截图', 'proof', 'split', '', '小鹿=终于不踩雷了！;阿紫=照着买的，太显白了', '评论区', ''],
  ['cite', '引用原文', 'proof', 'split', '唇部皮肤比手背薄，颜色更接近真实上嘴效果', '', '《彩妆基础》', '第 3 章'],
  ['search', '搜索框', 'proof', 'split', '口红怎么选', '口红怎么选不显黑;口红怎么选色号;口红怎么选适合自己', '', ''],
  ['notify', '消息通知', 'proof', 'overlay', '你关注的店铺上新了', '', '购物 App', '豆沙色唇釉到货'],
  ['news', '新闻标题', 'proof', 'split', '哑光口红销量同比上涨 **40%**', '', '美妆周刊', '2024.11'],
  ['cred', '资质卡', 'end', 'split', '小美', '持证化妆师;八年彩妆经验;服务过 3000+ 顾客', '关于我', ''],
  ['cta', '行动卡', 'end', 'overlay', '私信我，或者在**评论区**留言', '', '想聊聊？', '领取选色清单'],
  ['follow', '关注卡', 'end', 'overlay', '关注我，学会**选口红**', '', '小美的化妆间', '关注'],
  ['dm', '私信卡', 'end', 'overlay', '私信我「**色号**」', '', '一对一帮你选', '发私信'],
  ['ask', '评论卡', 'end', 'overlay', '评论区扣「**1**」', '', '', '发你选色清单'],
  ['get', '领取卡', 'end', 'overlay', '免费领取', '口红选色清单;肤色测试表', '粉丝福利', '点击主页链接'],
  ['next', '下期预告', 'end', 'overlay', '怎么选**粉底**不假白', '', '下期预告', '记得关注'],
  ['broll', '配图 + 人物小窗', 'media', 'pip-bl', '病人的健康', '', '', '']
] as const

export type WcardCard = (typeof WCARD_CARDS)[number]
export type WcardCardId = WcardCard[0]
export const WCARD_BY_ID = new Map<string, WcardCard>(WCARD_CARDS.map((card) => [card[0], card]))

/** 版式：[编号, 名字, 类型]。card = 卡片 + 人物；media = 配图 + 人物；talk = 只有人物 */
export const WCARD_LAYOUTS = [
  ['overlay', '真人整屏 + 顶部卡', 'card'],
  ['overlay-low', '真人整屏 + 底部卡', 'card'],
  ['split', '分屏（竖屏上卡下人，横屏左卡右人）', 'card'],
  ['split-top', '上卡下人', 'card'],
  ['split-bottom', '上人下卡', 'card'],
  ['split-left', '左卡右人', 'card'],
  ['split-right', '左人右卡', 'card'],
  ['inset', '大人像 + 小卡片', 'card'],
  ['full', '纯卡片', 'card'],
  ['full-pip', '纯卡片 + 圆形人像', 'card'],
  ['pip-bl', '配图 + 左下小窗', 'media'],
  ['pip-br', '配图 + 右下小窗', 'media'],
  ['pip-round', '配图 + 圆形小窗', 'media'],
  ['media-split', '配图分屏（上图下人 / 左图右人）', 'media'],
  ['duo', '双配图并排 + 小窗', 'media']
] as const
export type WcardLayout = (typeof WCARD_LAYOUTS)[number][0]

/** 强调色：[编号, 名字, 主色]（✓ 用主色，✗ 固定红色） */
export const WCARD_ACCENTS = [
  ['green', '薄荷绿', '#1f9d61'],
  ['blue', '海蓝', '#2563eb'],
  ['orange', '橙', '#ea6a1c'],
  ['violet', '紫', '#7c4ddb'],
  ['teal', '青', '#0f8f8a'],
  ['rose', '玫红', '#d63d74'],
  ['amber', '琥珀', '#c9870f']
] as const

/** 纸面：[编号, 名字, 底色, 次底色, 纹样, 深色] */
export const WCARD_PAPERS = [
  ['warm', '暖米白', '#ece8df', '#e2ddd2', 'plain', false],
  ['cool', '雾灰蓝', '#e7ebef', '#dbe1e7', 'plain', false],
  ['mint', '浅薄荷', '#e5efe8', '#d8e6dc', 'plain', false],
  ['sand', '沙色', '#efe6d6', '#e5d9c4', 'plain', false],
  ['blush', '浅杏粉', '#f3e6e1', '#eadad3', 'plain', false],
  ['grid', '细格纸', '#efece5', '#e6e2d9', 'grid', false],
  ['dot', '点阵纸', '#eeebe4', '#e4e0d7', 'dot', false],
  ['lined', '横线纸', '#f0ede6', '#e7e3da', 'line', false],
  ['grain', '淡纹理', '#ebe6dc', '#dfd9cc', 'grain', false],
  ['glow', '柔光渐变', '#eae6f1', '#e8ece4', 'glow', false],
  ['dark', '深灰版', '#26282d', '#1c1d21', 'plain', true],
  ['navy', '深蓝版', '#1d2a3d', '#141d2b', 'dot', true]
] as const

/** 人名条：[编号, 名字] */
export const WCARD_NAME_STYLES = [
  ['bar', '竖条白卡'],
  ['pill', '头像胶囊'],
  ['duo', '双色名牌'],
  ['line', '粗字下划线'],
  ['badge', '认证名片']
] as const

/** 贴纸动画：[编号, 名字, 小分类] */
export const WCARD_MARKS = [
  ['check', '绿色对勾', '圆标与标签'],
  ['cross', '红色叉号', '圆标与标签'],
  ['num', '编号圆点', '圆标与标签'],
  ['badge', '数字角标', '圆标与标签'],
  ['chip', '白色标签条', '圆标与标签'],
  ['price', '价格签', '圆标与标签'],
  ['bubble', '对话气泡', '圆标与标签'],
  ['hot', 'HOT 角标', '圆标与标签'],
  ['new', 'NEW 角标', '圆标与标签'],
  ['sale', '折扣角标', '圆标与标签'],
  ['arrow', '指向箭头', '强调标记'],
  ['underline', '强调下划线', '强调标记'],
  ['circle', '圈重点', '强调标记'],
  ['highlight', '高亮笔划', '强调标记'],
  ['spark', '闪光点缀', '强调标记'],
  ['up', '上涨箭头', '强调标记'],
  ['down', '下跌箭头', '强调标记'],
  ['cursor', '鼠标点击', '强调标记'],
  ['star', '星标', '图标'],
  ['warn', '警告', '图标'],
  ['bulb', '灯泡', '图标'],
  ['question', '问号', '图标'],
  ['thumb', '点赞', '图标'],
  ['thumbdown', '踩', '图标'],
  ['heart', '爱心', '图标'],
  ['fire', '火爆', '图标'],
  ['bolt', '闪电', '图标'],
  ['pin', '定位', '图标'],
  ['clock', '时钟', '图标'],
  ['bell', '提醒铃', '图标'],
  ['lock', '锁', '图标'],
  ['gift', '礼物', '图标'],
  ['crown', '皇冠', '图标'],
  ['trophy', '奖杯', '图标'],
  ['target', '靶心', '图标'],
  ['eye', '眼睛', '图标'],
  ['ban', '禁止', '图标'],
  ['play', '播放键', '图标'],
  ['plus', '加号', '图标']
] as const
export type WcardMarkId = (typeof WCARD_MARKS)[number][0]
