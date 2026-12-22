/**
 * 人像排版 风格24–28「跟头口播」组件目录：每种风格自己的关键词摆法、字幕排版、MG 演示、入场动画（id + 中文名 + 字段写法）。
 *
 * 五种风格共同的硬规则（用户 2026-12-09 定）：
 * - 主画面整屏，按头跟踪做丝滑的小幅晃动和缩放（不露出画面外），关键词入场时主画面跟着小幅推一下；
 * - B-roll 直接全屏；MG 两种：透明叠在主画面上（头后 / 头顶 / 字幕下方），或全屏；
 * - 关键词只有两种位置：抠像后放在人后、头顶（被头遮住一点），或头的左右两侧；
 * - 字幕在胸前；转场只有硬切、推入（上下左右）、甩镜。
 * 五种风格各是一套独立设计，组件不互通。引擎 preview-engine/src/fxE2t*.ts 按这里的 id 画，
 * 编排工具 apps/desktop/src/shared/editor2TrackStyles.ts 按这里校验和写说明。
 */
export type E2tEntry = readonly [id: string, name: string]
/** 关键词摆法：back = 人后头顶（抠像时被头遮住一点），side = 头的左右两侧 */
export type E2tKeyword = readonly [id: string, name: string, place: 'back' | 'side']
/** MG：modes 里 over = 透明叠在主画面上（头后 / 头顶 / 字幕下方），full = 全屏 */
export type E2tMg = readonly [id: string, name: string, fields: string, modes: 'over' | 'full' | 'both']
export type E2tStyleCatalog = {
  number: number
  key: 'pop' | 'neon' | 'lab' | 'cover' | 'habit'
  name: string
  oneLine: string
  topic: string
  look: string
  /** 样片用的字幕文件（Aprilynne Alter 目录里的编号） */
  sample: string
  keywords: readonly E2tKeyword[]
  subs: readonly E2tEntry[]
  defaultSub: string
  mgs: readonly E2tMg[]
  anims: readonly E2tEntry[]
  defaultAnim: string
  defaultTrans: string
}
/** 转场（五种风格共用这几种，用户定：只有硬切、推入、甩镜） */
export const E2T_TRANS: readonly E2tEntry[] = [
  ['cut', '硬切'], ['pushL', '向左推入'], ['pushR', '向右推入'], ['pushU', '向上推入'], ['pushD', '向下推入'], ['whip', '横向甩镜'], ['whipV', '竖向甩镜']
]
const K = (s: string, place: 'back' | 'side'): E2tKeyword[] =>
  s.split('；').map((x) => {
    const [id, name] = x.split(' ')
    return [id as string, name as string, place] as const
  })
const E = (s: string): E2tEntry[] => s.split('；').map((x) => {
  const i = x.indexOf(' ')
  return [x.slice(0, i), x.slice(i + 1)] as const
})

export const E2T_CATALOG: readonly E2tStyleCatalog[] = [
  {
    number: 24,
    key: 'pop',
    name: '爆款开场',
    oneLine: '粗斜体白字压黑描边、柠檬黄色块，关键词压在头顶被头挡住一点，贴纸感 MG，镜头跟着头轻晃、关键词进来推一下',
    topic: '开场、钩子、爆款方法、观点输出',
    look: '真人整屏；粗斜体白字 + 黑描边 + 柠檬黄色块；贴纸、爆炸框、斜切条；甩镜进出 B-roll',
    sample: '36',
    keywords: [
      ...K('stack 双层大字压头顶；slab 黄色色块大字；arc 弧形大字绕头顶；giant 巨字半遮在头后；outline 空心描边巨字；duo 两词错位叠；count 巨号数字；tilt 斜切大字条；shadow 黑影立体字；burst 爆炸框大字', 'back'),
      ...K('tag 头侧贴纸标签；list 并列词竖排；arrow 箭头指着头；bubble 对话气泡；ladder 三词阶梯；versus 上下对比两词；tick 勾选并列；pill 胶囊词条叠；stamp 斜盖章；meter 进度条加词', 'side')
    ],
    subs: E('pop 关键词放大变黄；under 关键词放大、其余小字在下；over 关键词放大、其余小字在上；sandwich 小字上下夹住关键词；block 关键词压黄色块；line2 第二行关键词巨字；karaoke 逐词点亮；slant 整句斜体、关键词更斜更大；stroke 粗黑描边白字；bounce 关键词跳一下；boxed 关键词黑框白字；ghost 关键词巨大淡影垫在后面；marker 黄色荧光笔划过关键词；split 关键词居中、两边小字；quote 大引号夹关键词；stack3 三段阶梯；number 数字滚动放大；sticker 关键词斜贴纸；type 打字机逐字出；shake 关键词抖一下'),
    defaultSub: 'pop',
    mgs: [
      ['timeline', '视频时间轴（开场那一段高亮）', '标签/开场占比 0.1', 'both'],
      ['dropoff', '留存曲线（开头掉一半）', '标题/掉到的百分比', 'both'],
      ['formula', '四步公式步进', '步骤/步骤/步骤/步骤', 'both'],
      ['promise', '标题 + 封面 = 剧情承诺', '标题字/封面字/结果', 'both'],
      ['fivesec', '前 5 秒倒计时', '秒数/说明', 'over'],
      ['gap', '好奇缺口（知道 vs 想知道）', '知道的/想知道的', 'both'],
      ['stopwatch', '价值到达时间秒表', '秒数/说明', 'over'],
      ['usp', '独特卖点四柱', '柱/柱/柱/柱', 'both'],
      ['jenga', '积木塔（怎么倒才好看）', '标题/说明', 'both'],
      ['script', '双栏脚本表（听到 / 看到）', '听到:看到/听到:看到', 'full'],
      ['hover', '悬停静音预览', '标题/说明', 'both'],
      ['sidebar', '推荐栏里一排同题视频', '标题/你的视频', 'full'],
      ['chain', '矛盾 → 说出来 → 打断', '环节/环节/环节', 'both'],
      ['meter45', '开场 45 秒刻度', '秒数/说明', 'over'],
      ['counter', '大数字滚动', '数值/说明', 'both'],
      ['checklist', '勾选清单', '条目/条目/条目', 'both'],
      ['vs', '左右对比', '左:说明/右:说明', 'both'],
      ['quote', '金句贴纸卡', '原话/出处', 'both'],
      ['steps', '编号步骤', '步骤/步骤/步骤', 'both'],
      ['arrowflow', '箭头流程', '环节/环节/环节', 'over'],
      ['reaction', '惊叹爆点框', '大字/小字', 'over']
    ],
    anims: E('pop 弹出；slam 砸下来；punch 冲出来再回位；spinin 转着进；swing 摆进来；zoomout 从大缩回；rise 上升；drop 落下；slidel 左滑入；slider 右滑入；stretch 拉伸回弹；squash 压扁回弹；flash 白闪出现；jolt 抖进来；flipx 横翻；flipy 竖翻；wipe 色块擦出；unfold 展开；bounce 弹跳；scaleup 放大定格'),
    defaultAnim: 'pop',
    defaultTrans: 'whip'
  },
  {
    number: 25,
    key: 'neon',
    name: '片场取景器',
    oneLine: '画面像透过相机取景器看：白色取景角标、REC 计时和对焦框常驻，暖白粗黑字配录制红和琥珀两色，炭灰半透明面板，干净好读',
    topic: '镜头表现、口播技巧、创作者成长、幕后',
    look: '真人整屏不压暗；取景器白色细角标、REC 计时、电量、对焦框；暖白粗黑字 + 柔阴影，录制红 / 琥珀点缀；炭灰半透明面板；向左推入',
    sample: '03',
    keywords: [
      ...K('headline 大字 + 琥珀下划线；slate 场记板写字；framed 取景框套住大字；timecode 时间码 + 大字；duo 上小下大两层字；record 红点 REC + 大字；stripe 拍板条纹横条；focus 对焦框锁定大字；countdown 倒数圈 + 词；ticker 横向字幕条', 'back'),
      ...K('lower 姓名条式两行；chips 炭灰标签并列；cue 提词器卡（当前行亮）；levels 音量条 + 词；memo 拍摄备注卡；shotlist 镜头清单打勾；pointer 引线指着头；stat 读数（数字 + 单位）；corner 琥珀角标签；steps 竖排 1-2-3', 'side')
    ],
    subs: E('clean 白字柔阴影、关键词琥珀放大；under 关键词放大、小字在下；over 关键词放大、小字在上；sandwich 小字上下夹住关键词；recbar 句首 REC 红点；boxkey 关键词炭灰底；underline 关键词琥珀下划线；karaoke 逐词点亮；line2 第二行关键词巨字；split 关键词居中、两边小字；cinema 电影字幕（细字 + 关键词粗）；timecode 句首小时间码；prompter 提词器卷动；focus 关键词先虚后实；bracket 关键词套取景角标；redkey 关键词录制红；stack3 三段阶梯；type 打字机；count 数字滚动；pop 关键词弹出'),
    defaultSub: 'clean',
    mgs: [
      ['lens', '镜头靶心（眼睛看这里）', '说明/提示', 'both'],
      ['recbtn', '录制键 + 计时', '计时/说明', 'over'],
      ['freetalk', '自由说话 10 分钟进度', '分钟/说明', 'both'],
      ['callgrid', '视频通话网格', '说明/名字/名字/名字', 'both'],
      ['energy', '能量表推到 120%', '百分比/说明', 'both'],
      ['cue', '逐字稿 vs 要点', '逐字稿:说明/要点:说明', 'full'],
      ['posture', '坐姿示意（肩、下巴、手）', '要点/要点/要点', 'both'],
      ['reps', '练习次数计数', '次数/说明', 'over'],
      ['awkward', '尴尬 → 自然滑杆', '左端/右端/位置 0–1', 'both'],
      ['checkout', '结账机器式说话', '原话/吐槽', 'both'],
      ['tipno', '第 N 个技巧牌', '编号/技巧名', 'both'],
      ['mirror', '镜头里的小倒影', '说明/提示', 'over'],
      ['wave', '声波（说话音量）', '说明/提示', 'over'],
      ['clap', '场记板', '场次/说明', 'both'],
      ['compare', '前后对比', '之前:说明/之后:说明', 'full'],
      ['counter', '大数字', '数值/说明', 'both'],
      ['checklist', '拍摄清单', '条目/条目/条目', 'both'],
      ['quote', '金句字幕卡', '原话/出处', 'both'],
      ['steps', '编号步骤', '步骤/步骤/步骤', 'both'],
      ['timer', '倒计时圈', '秒数/说明', 'over'],
      ['spotlight', '聚光灯打在一个词上', '词/说明', 'both']
    ],
    anims: E('focus 对焦（虚到实）；fade 淡入；rise 上升；drop 落下；slidel 左滑入；slider 右滑入；iris 光圈打开；shutter 快门上下合拢；wipe 擦出；zoomin 推近到位；zoomout 拉远到位；rack 焦点拉过来；flash 闪光灯一下；blink REC 眨两下；pan 平移进画；dolly 远处推来；scan 逐行扫出；type 打字出现；pop 弹出；cut 硬切出现'),
    defaultAnim: 'focus',
    defaultTrans: 'pushL'
  },
  {
    number: 26,
    key: 'lab',
    name: '心理实验室',
    oneLine: '白色实验记录纸感、等宽标签和坐标网格，薄荷绿 + 墨蓝，关键词像实验标签贴在人后，MG 是脑图、读数和对照实验',
    topic: '心理学、原理拆解、数据和研究、方法论',
    look: '真人整屏 + 轻微冷调；白底标签、方括号、坐标网格、引线标注；等宽字 + 窄黑体；向上推入转场',
    sample: '08',
    keywords: [
      ...K('label 实验标签牌；formula 公式式大字；bracket 方括号大字；specimen 标本框；plot 坐标轴上的词；tape 编号胶带字；brainlabel 脑区标注；stamp 实验章；hilite 荧光笔大字；stack 层叠记录卡', 'back'),
      ...K('readout 读数行；list 编号清单并列；leader 引线标注；scale 刻度条；pair 对照组两词；flow 三词流程；note 记录便签；percent 百分比加词；cell 表格格子；pin 标签图钉', 'side')
    ],
    subs: E('mono 等宽字、关键词加粗放大；label 关键词变标签；under 关键词放大、小字在下；over 关键词放大、小字在上；sandwich 小字上下夹住关键词；hilite 薄荷荧光笔；bracket 方括号括住关键词；underline 波浪下划线；num 关键词换读数样式；field 字段式（名：值）；line2 第二行关键词巨字；karaoke 逐词扫过；strike 删掉旧词改新词；tag 关键词灰底；cite 小号上标注释；type 打字机；split 关键词居中、两边小字；frame 细框整句；box 关键词墨蓝块；caps 字距拉开的小标加关键词'),
    defaultSub: 'mono',
    mgs: [
      ['brain', '脑区图（亮一块）', '脑区/说明', 'both'],
      ['filter', '注意力过滤漏斗', '输入/输入/输入/留下的', 'both'],
      ['updown', '自下而上 vs 自上而下', '自下而上:说明/自上而下:说明', 'full'],
      ['contrast', '对比色块（颜色 / 大小 / 音量）', '维度/维度/维度', 'both'],
      ['motion', '运动检测雷达', '说明/提示', 'over'],
      ['overload', '信息过载', '说明/提示', 'both'],
      ['emotion', '情绪轮', '情绪/情绪/情绪/情绪', 'both'],
      ['memory', '遗忘曲线', '标题/说明', 'both'],
      ['dopamine', '多巴胺读数', '百分比/说明', 'over'],
      ['persuade', '说服三角', '角/角/角', 'both'],
      ['heatmap', '眼动热图', '说明/提示', 'both'],
      ['neuron', '神经元放电', '说明/提示', 'over'],
      ['experiment', '实验卡（假设 / 结果）', '假设/结果', 'full'],
      ['bars', '对照组条形', '标题/名:值/名:值', 'both'],
      ['pie', '占比环', '标题/百分比', 'both'],
      ['counter', '读数大数字', '数值/说明', 'both'],
      ['checklist', '记录清单', '条目/条目/条目', 'both'],
      ['quote', '引用卡（研究原话）', '原话/出处', 'both'],
      ['steps', '实验步骤', '步骤/步骤/步骤', 'both'],
      ['vs', '对照两列', '左:说明/右:说明', 'both'],
      ['scatter', '散点和趋势线', '标题/说明', 'both']
    ],
    anims: E('type 打字出现；wipe 线擦出；fade 淡入；rise 上升；plot 描线画出；scan 扫描；mask 从线下升起；grid 网格先出；slidel 左滑入；slider 右滑入；reveal 遮罩打开；tick 刻度跳出；blinds 百叶窗；fold 折叠展开；focus 失焦到清楚；zoom 推近；drop 落下；stamp 盖章；pulse 脉冲一下；count 数字跳'),
    defaultAnim: 'type',
    defaultTrans: 'pushU'
  },
  {
    number: 27,
    key: 'cover',
    name: '封面工坊',
    oneLine: '海报色块（正红 / 钴蓝 / 白）、巨号数字和裁切标记，关键词像封面大字压在人后，MG 是封面、电视首页和 A/B 测试',
    topic: '封面、标题、包装、设计技巧、对比测评',
    look: '真人整屏；正红 / 钴蓝 / 白色块，巨号窄粗字，裁切标记、半调网点、斜贴卡片；向右推入转场',
    sample: '42',
    keywords: [
      ...K('giant 巨字色块；crop 裁切标记大字；halftone 网点大字；badge 圆章大字；band 横色带；stencil 镂空字；cut 斜切两色字；tilt3d 斜贴字卡；number 巨号数字；poster 海报标题叠层', 'back'),
      ...K('tag 价签；stack 色块并列；arrow 粗箭头；circle 红圈；ticket 票根；rank 排行；compare 前后两格；checks 勾叉对照；strip 胶片条；frame 取景框', 'side')
    ],
    subs: E('block 关键词压色块；cut 关键词斜切两色；under 关键词放大、小字在下；over 关键词放大、小字在上；sandwich 小字上下夹住关键词；giant 关键词巨字占半行；halftone 关键词网点阴影；crop 裁切标记框住关键词；stencil 关键词镂空；line2 第二行关键词巨字；karaoke 逐词换色；band 整句色带；tilt 关键词斜贴；two 双色字；badge 关键词进圆章；outline 关键词描边空心；arrow 箭头指向关键词；split 关键词居中、两边小字；redcircle 红圈圈住关键词；stamp 关键词盖章'),
    defaultSub: 'block',
    mgs: [
      ['tvgrid', '电视首页（只看得到上半）', '说明/提示', 'full'],
      ['test50', '50% 测试（遮住下半）', '说明/提示', 'both'],
      ['device', '设备占比（电视 vs 手机）', '电视:值/手机:值', 'both'],
      ['remote', '遥控器按下键', '说明/提示', 'over'],
      ['titleshrink', '标题变小（新旧推荐栏）', '旧版/新版', 'full'],
      ['thirds', '三分之一处加字', '封面字/说明', 'both'],
      ['elements', '三元素规则', '元素/元素/元素', 'both'],
      ['contrastchk', '对比度检查', '说明/提示', 'both'],
      ['mobile', '手机尺寸测试', '说明/提示', 'both'],
      ['abtest', 'A/B 测试', 'A:点击率/B:点击率', 'both'],
      ['feedback', '90% 都是同一条反馈', '百分比/说明', 'both'],
      ['thumbcard', '封面卡（素材）', '封面字/说明', 'both'],
      ['counter', '巨号数字', '数值/说明', 'both'],
      ['checklist', '勾叉清单', '条目/条目/条目', 'both'],
      ['vs', '左右对比', '左:说明/右:说明', 'both'],
      ['quote', '金句海报', '原话/出处', 'both'],
      ['steps', '编号步骤', '步骤/步骤/步骤', 'both'],
      ['rank', '排行榜', '名:值/名:值/名:值', 'both'],
      ['pie', '色块占比', '标题/名:值/名:值', 'both'],
      ['grid4', '四宫格（素材）', '格/格/格/格', 'full'],
      ['zoomfocus', '局部放大圈', '说明/提示', 'over']
    ],
    anims: E('slam 砸下；tilt 倾斜落定；cut 斜切进；wipe 色块擦出；stamp 盖章；flip 翻牌；drop 落下；slidel 左滑入；slider 右滑入；rise 上升；zoom 推近；halftone 网点显影；print 套印错位归位；pop 弹出；tear 撕开出现；shutter 快门开合；band 色带扫过；spin 旋入；stretch 拉伸；iris 圆形打开'),
    defaultAnim: 'slam',
    defaultTrans: 'pushR'
  },
  {
    number: 28,
    key: 'habit',
    name: '习惯打卡',
    oneLine: '奶油底色块、圆润粗体和胶囊标签，橙色 + 草绿，打勾、进度环、连续打卡日历，关键词像打卡贴纸贴在头顶和两侧',
    topic: '习惯、计划、成长、清单类干货',
    look: '真人整屏 + 暖调；圆角胶囊、进度环、勾选框、日历格；圆润粗体；向下推入转场',
    sample: '39',
    keywords: [
      ...K('pill 胶囊大字；ring 进度环中的大字；streak 连续天数火苗；calendar 日历格大字；badge 勋章；rounded 圆体双层；bubble 圆气泡；clock 闹钟加字；level 等级条；arc 弧形字', 'back'),
      ...K('checks 打勾清单；chips 胶囊并列；steps 阶梯；counter 计数；todo 待办卡；bar 进度条；tally 划线计数；note 备忘录；arrow 圆头箭头；versus 前后两格', 'side')
    ],
    subs: E('pill 关键词进胶囊；check 关键词前打勾；under 关键词放大、小字在下；over 关键词放大、小字在上；sandwich 小字上下夹住关键词；round 整句圆角底；bar 关键词下面长出进度条；line2 第二行关键词巨字；karaoke 逐词点亮；count 关键词数字滚动；bubble 关键词圆泡；tick 逐词打勾；soft 柔阴影圆体；split 关键词居中、两边小字；badge 关键词勋章；dot 关键词前圆点；ring 关键词套进度环；stack3 三段阶梯；note 便签条；bounce 关键词弹一下'),
    defaultSub: 'pill',
    mgs: [
      ['tenmin', '十分钟闹钟', '分钟/说明', 'both'],
      ['ideas10', '每天十个点子', '数量/说明', 'both'],
      ['funnel', '3650 → 36 漏斗', '上层:值/下层:值/说明', 'both'],
      ['mirror', '多账号镜像法', '账号/账号/账号', 'full'],
      ['habits7', '七个习惯清单', '习惯/习惯/习惯', 'both'],
      ['streak', '打卡日历', '天数/说明', 'both'],
      ['subs100k', '关注数推到 10 万', '数值/说明', 'both'],
      ['ringprog', '进度环', '百分比/说明', 'over'],
      ['notes', '手机备忘录', '标题/条目/条目', 'both'],
      ['top1', '前 1% 徽章', '百分比/说明', 'over'],
      ['compound', '复利曲线', '标题/说明', 'both'],
      ['phonefeed', '主页推荐流', '说明/提示', 'full'],
      ['counter', '大数字', '数值/说明', 'both'],
      ['checklist', '打勾清单', '条目/条目/条目', 'both'],
      ['vs', '前后对比', '之前:说明/之后:说明', 'both'],
      ['quote', '金句便签', '原话/出处', 'both'],
      ['steps', '编号步骤', '步骤/步骤/步骤', 'both'],
      ['timer', '倒计时圈', '秒数/说明', 'over'],
      ['bars', '每周柱状', '标题/名:值/名:值', 'both'],
      ['pie', '占比环', '标题/百分比', 'both'],
      ['routine', '一天的时间块', '时间:事情/时间:事情', 'full']
    ],
    anims: E('bounce 弹跳；pop 弹出；rise 上升；drop 落下；slidel 左滑入；slider 右滑入；spring 弹簧拉开；squash 压扁回弹；wobble 晃一晃；roll 滚进来；fade 淡入；check 打勾后出现；fill 颜色填满；grow 从小长大；flip 翻面；swing 摆进；zoom 推近；wipe 擦出；tick 一格格出现；jelly 果冻抖'),
    defaultAnim: 'bounce',
    defaultTrans: 'pushD'
  }
]
export const E2T_BY_NUMBER: ReadonlyMap<number, E2tStyleCatalog> = new Map(E2T_CATALOG.map((s) => [s.number, s]))
export const e2tEffectIdOf = (n: number): string => `fx-e2t-s${n}`
