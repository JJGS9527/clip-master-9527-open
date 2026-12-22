/** 旅行影像风格2–9。组件 ID、风格配方和工具入口都从此表取。 */
export type E10LegacyPart = {
  key: string
  name: string
  mode: 'chapter' | 'task' | 'workbench' | 'portrait' | 'route' | 'postcard' | 'montage' | 'title' | 'detail' | 'sound' | 'fade' | 'recipe' | 'process' | 'result' | 'speaker' | 'quote' | 'compare' | 'metric' | 'screen' | 'pointer' | 'formula' | 'archive' | 'timeline' | 'source'
  slots: number
  copy: string
}
export type E10LegacyStyle = {
  number: number
  name: string
  sources: string
  palette: readonly [string, string, string]
  lead: number
  defaultSec: number
  recipe: string
  parts: readonly E10LegacyPart[]
}
const part = (key: string, name: string, mode: E10LegacyPart['mode'], slots: number, copy: string): E10LegacyPart => ({ key, name, mode, slots, copy })

export const E10_LEGACY_STYLES: readonly E10LegacyStyle[] = [
  { number: 2, name: '工作日记', sources: '视频参考分析 01/09/11/15；vlog参考分析 05/12/23', palette: ['#EDF3EA', '#20322E', '#84BFA9'], lead: .2, defaultSec: 2.4,
    recipe: '按到场、说计划、动手过程、反馈与收尾组织。到场或手上动作完成才换镜；同期声的感受句保留真人，物件和操作才切实拍。忙碌段约 2.2 秒一镜，使用记录条交代时间。',
    parts: [part('chapter','工位时间条','chapter',0,'09:10|到工位'),part('task','任务焦点清单','task',0,'梳理需求|开始制作|交付检查'),part('bench','主工序与细节双窗','workbench',2,'当前步骤|局部'),part('recap','日终回看便签','quote',0,'完成初稿|明天继续校对')] },
  { number: 3, name: '旅行路书', sources: '视频参考分析 02/07；vlog参考分析 10/14/15/20', palette: ['#F1E8D2', '#243D3A', '#DB7658'], lead: .45, defaultSec: 3.3,
    recipe: '地点建立镜 → 到达动作 → 体验细节 → 一句回望；先出地名实景，再给地名，短预告可先走三镜。转地点才用路书，景别按远、中、近轮转。',
    parts: [part('chapter','地名与站序','chapter',0,'第 02 站|河谷小镇'),part('route','地点路径进度','route',1,'出发|老街|观景台'),part('postcard','旅途明信片窗','postcard',1,'到达之后'),part('montage','远中近三镜预告','montage',3,'远景|行走|细节')] },
  { number: 4, name: '静默电影短片', sources: 'vlog参考分析 01/03/07/13/16/22；视频参考分析 01', palette: ['#171B21', '#F7EAD3', '#D97852'], lead: 0, defaultSec: 4,
    recipe: '用现场声与实景建立空间。动作段逐步加快，接触、开门或拿起作为切点；动作结果停久一点。标题倾向留到尾镜，台词少时保留环境音。',
    parts: [part('title','宽字距尾镜片名','title',0,'深夜的咖啡'),part('detail','接触动作窄幅切入','detail',1,'开门'),part('sound','环境声短注','sound',0,'门铃轻响'),part('fade','暗场呼吸段落','fade',0,'凌晨两点')] },
  { number: 5, name: '料理过程', sources: '视频参考分析 18/01；vlog参考分析 01/11', palette: ['#F3E8D7', '#33251A', '#B86E45'], lead: 0, defaultSec: 3.5,
    recipe: '备料、下锅、火候、装盘按完成点剪，一步一镜且说明与动作同帧；保留水声锅声，揭盖或装盘结果停久，给用量和步骤的文字都来自用户素材。',
    parts: [part('measure','配方克数单','recipe',0,'面粉:120 g|牛奶:80 ml'),part('process','下料动作插窗','process',1,'下锅|转小火'),part('result','装盘结果留镜','result',1,'装盘'),part('sound','烹饪声源标识','sound',0,'锅里滋滋响')] },
  { number: 6, name: '对谈现场', sources: '视频参考分析 03/04/08/13；vlog参考分析 15', palette: ['#1D2734', '#F4F6F8', '#8BB2DF'], lead: 0, defaultSec: 7.5,
    recipe: '由发言者和回应决定镜头，接话或提问后切。完整保留论证与反应停顿，人物姓名首次出现时标注，观点条短出现；有授权实拍才给对谈双窗。',
    parts: [part('speaker','发言者姓名与身份','speaker',0,'嘉宾|项目研究员'),part('quote','观点引句','quote',0,'我最关心的是可复现性'),part('compare','对谈并列机位','compare',2,'提问|回应'),part('chapter','议题换章条','chapter',0,'议题 02|如何验证')] },
  { number: 7, name: '数码实测', sources: '视频参考分析 05/12/17；vlog参考分析 08', palette: ['#111F2C', '#F3F7FC', '#64D1C1'], lead: .45, defaultSec: 5.5,
    recipe: '功能名触发同一功能的特写，较名词提前约半秒。测量给证据或对照，保持屏幕和实物同向可读；价格判断、质疑、结论回真人，避免错配素材。',
    parts: [part('metric','实测数值证据卡','metric',1,'续航实测|8 小时'),part('detail','功能指示特写','detail',1,'转轴手感'),part('compare','实测条件左右对照','compare',2,'标准模式|省电模式'),part('verdict','结论下沿条','speaker',0,'我的判断|更适合通勤')] },
  { number: 8, name: '屏幕操作教程', sources: '视频参考分析 14/16；vlog参考分析 09/19/21', palette: ['#1E2335', '#F8F1E5', '#F5CA64'], lead: .12, defaultSec: 4.2,
    recipe: '先展示结果，再拆成操作和可观察反馈；术语对应录屏区域，点击或改变参数时给定位；完整步骤保留，操作盲区用正放放大窗口。',
    parts: [part('screen','录屏主窗与步骤','screen',1,'步骤 1|调整关键帧'),part('pointer','操作区域指示线','pointer',0,'点这里修改'),part('formula','参数操作步骤卡','formula',0,'选择图层|设定关键帧|回放检查'),part('compare','教程成果前后对照','compare',2,'修改前|修改后')] },
  { number: 9, name: '史料讲述', sources: '视频参考分析 06/19；vlog参考分析 16/20', palette: ['#ECE0C7', '#3F3025', '#A15F52'], lead: .35, defaultSec: 5.8,
    recipe: '先讲人物与时间，再在专名附近展示对应史料，文字标明来源。地图、旧照只在有证据时使用；判断与叙事转折回主镜头，避免推断数字写成事实。',
    parts: [part('archive','史料图版与出处','archive',1,'手稿节选|来源：用户提供资料'),part('timeline','年代节点轴','timeline',0,'起点|转折|结果'),part('route','地图与行程信息','route',1,'起点|中继|终点'),part('source','引文出处签','source',0,'一段史料的摘录|出处与年份')] }
]
export const e10EffectId = (style: number, key: string): string => 'fx-e10-ref-' + style + '-' + key

export type E10FrameMode = 'date' | 'clock' | 'plain-lower' | 'hard' | 'travel-title' | 'ticket' | 'hard-caption' | 'black-in' | 'tracking' | 'ingredients' | 'cook' | 'dish' | 'dissolve' | 'interview' | 'prices' | 'side-price' | 'loading' | 'wrap' | 'grid' | 'prompt' | 'tip' | 'archive-full' | 'map-zoom' | 'map-ring' | 'map-year'
export type E10Part = {
  key: string
  name: string
  mode: E10FrameMode
  slots: number
  copy: string
  sec: number
  source: string
}
export type E10ReferenceStyle = Omit<E10LegacyStyle, 'parts'> & { parts: readonly E10Part[] }

const frame = (key: string, name: string, mode: E10FrameMode, slots: number, copy: string, sec: number, source: string): E10Part =>
  ({ key, name, mode, slots, copy, sec, source })

export const E10_REFERENCE_STYLES: readonly E10ReferenceStyle[] = [
  { number: 2, name: "工作日记", sources: "医学生 / 纽约新生活", palette: ["#e5eff0","#ffffff","#68a9b1"], lead: 0, defaultSec: 3,
    recipe: "到场全景挂短日期。切回真人说计划，身份只在首次清楚露脸时出现。翻页、记笔记按动作接整屏细节，旁白贯穿。钟点放在明确的时间跳变上。",
    parts: [
      frame("date", "青色日期签", "date", 0, "11月24日", 1.65, "视频参考分析/09-med-student 10:55.7–11:00.7 · datelabel_check.jpg"),
      frame("clock", "无底数字钟点", "clock", 0, "07:10", 1, "视频参考分析/09-med-student 12:54.2–12:55.5 · datelabel_check.jpg"),
      frame("identity", "日记人物角标", "plain-lower", 0, "小林|实习日记", 2, "视频参考分析/10-nyc-22 00:49.5–00:51.3 · text_overlays.jpg"),
      frame("hands", "工作动作整屏", "hard", 1, "", 1.5, "视频参考分析/09-med-student 06:17.2–06:23.8 · elements_check.jpg")
    ] },
  { number: 3, name: "旅行路书", sources: "瑞士公路 / 秋季返校", palette: ["#fbf1dd","#fff9e7","#dca371"], lead: 0.24, defaultSec: 3,
    recipe: "先建立地点再叠白色双层地名。站次只在抵达镜用纸片。提到车票和路线时切桌面实物，数字可单独敲在反应镜，随后回到原行进顺序。",
    parts: [
      frame("place", "全景双层地名", "travel-title", 0, "公路旅行|河谷小镇", 2.1, "vlog参考分析/15-switzerland 00:05 · text_ovl12.jpg"),
      frame("stop", "站次纸签", "ticket", 0, "第 01 站|山谷入口", 2.5, "vlog参考分析/18-ultimate-fall 02:34 · text_title16.jpg"),
      frame("evidence", "票据与地图整屏", "hard-caption", 1, "先把回程车票和线路核对一遍", 3, "vlog参考分析/15-switzerland 06:38 · text_ovl12.jpg"),
      frame("number", "反应镜白字数字", "clock", 0, "25 公里", 1.5, "vlog参考分析/15-switzerland 00:53 · text_ovl12.jpg")
    ] },
  { number: 4, name: "静默电影短片", sources: "凌晨咖啡 / UNSAVED", palette: ["#0b0b0d","#efdec1","#bd8056"], lead: 0, defaultSec: 3,
    recipe: "先用空间宽镜建立位置。按门铃、手指接触、拿起等动作硬切近景。动作串可以压到半秒左右，尾镜不再加反应窗，宽字距片名留在实景上。",
    parts: [
      frame("open", "暗场入实景", "black-in", 0, "", 2, "vlog参考分析/01-am-coffee 00:00–00:04.8 · spread_1.jpg"),
      frame("impact", "接触点整屏硬切", "hard", 1, "", 0.55, "vlog参考分析/22-unsaved 01:10.1–01:10.7 · spread_1.jpg"),
      frame("space", "空间长镜", "hard", 1, "", 4.5, "vlog参考分析/01-am-coffee 00:17.1–00:31.9 · spread_1.jpg"),
      frame("endtitle", "实景宽字距尾题", "tracking", 0, "夜 里 买 咖 啡", 4, "vlog参考分析/01-am-coffee 01:31.1 起 · spread_1.jpg")
    ] },
  { number: 5, name: "料理过程", sources: "秋季返校 / 韩式料理", palette: ["#fff2db","#514034","#da8b58"], lead: 0, defaultSec: 3,
    recipe: "同一批食材只列一次。备料中景卡贴左上，换到搅拌特写时可移到右下。下锅时用动作底标。上桌保留完整近镜，菜名靠空白处。",
    parts: [
      frame("ingredients", "食材纸笺", "ingredients", 0, "食材|南瓜泥 · 120 g|牛奶 · 80 ml|鸡蛋 · 1 个", 3.2, "vlog参考分析/18-ultimate-fall 19:06.5 / 20:12 · text_title16.jpg"),
      frame("cook", "圆形料理手写章", "cook", 0, "小火煎至上色", 2.5, "vlog参考分析/18-ultimate-fall 20:21 · text_title16.jpg"),
      frame("dish", "上桌实景与菜名", "dish", 1, "南瓜松饼|趁热上桌", 3.8, "视频参考分析/18-korean-cooking 20:37 / 27:53.5 · titles_labels.jpg"),
      frame("prep", "下料动作整屏", "hard", 1, "", 2.1, "vlog参考分析/18-ultimate-fall 20:10.5–20:12 · text_title16.jpg")
    ] },
  { number: 6, name: "对谈现场", sources: "AI 圆桌 / 双人采访", palette: ["#13171b","#fbfbfa","#bccdad"], lead: 0, defaultSec: 3,
    recipe: "用同一空间的全景建立席位，发言开始切单人。接话处用全景或预排反应镜，单人回答保持完整。引用长图用全屏证据，讲到图上具体内容时可用资料和发言者同屏。",
    parts: [
      frame("room", "全桌建立机位", "hard", 1, "", 3.2, "视频参考分析/03-ai-debate 00:05.3–00:12.7 · open_1.jpg"),
      frame("name", "人物留白身份字", "plain-lower", 0, "林远|产品研究员", 2.5, "视频参考分析/03-ai-debate 1058.64–1060.20s · trans_1.jpg"),
      frame("chart", "论据整屏交叠", "dissolve", 1, "", 4, "视频参考分析/03-ai-debate 371.80–372.64s / 385.24–386.00s · trans_1.jpg"),
      frame("paper", "资料与发言者等分", "interview", 1, "", 3.4, "视频参考分析/03-ai-debate 4694.28–4695.55s · trans_1.jpg")
    ] },
  { number: 7, name: "数码实测", sources: "S26 实测", palette: ["#eeeae5","#181a1d","#b81330"], lead: 0.24, defaultSec: 3,
    recipe: "先让真人提出问题，必要时切操作实物。讲型号时可同屏列价，逐代对比用整屏红黑价格表。条件、单位从素材取，结束回到真人判断。",
    parts: [
      frame("prices", "整屏逐代红黑价表", "prices", 0, "上一代:¥3999 · 128 GB|新一代:¥4299 · 256 GB", 3.1, "视频参考分析/12-s26-ultra 01:10–01:28.5 · detail_1.jpg"),
      frame("hand", "实物操作硬切", "hard", 1, "", 1.3, "视频参考分析/12-s26-ultra 08:02.30 · detail_1.jpg"),
      frame("sideprice", "红底价签与真人半屏", "side-price", 0, "标准:¥4299|进阶:¥5299|旗舰:¥6299", 3.4, "视频参考分析/12-s26-ultra 00:57.60–01:02.00 · detail_1.jpg"),
      frame("loading", "电子字样预告", "loading", 0, "读取实测结果", 0.85, "视频参考分析/12-s26-ultra 00:36.90–00:37.30 · detail_1.jpg")
    ] },
  { number: 8, name: "屏幕操作教程", sources: "AE 文字动效 / Vlog 剪辑教学", palette: ["#f2f1ef","#161717","#3ded77"], lead: 0, defaultSec: 3,
    recipe: "开场用成品动作证明学完效果，再演示制作。把术语出现和动效对应，保留录屏操作到结果的因果。提示条先出底和图标再填文字。",
    parts: [
      frame("wrap", "沿人像轮廓逐词入场", "wrap", 1, "让文字|沿着|人物|轮廓|出现", 3.6, "视频参考分析/14-ae-kinetic-type 00:00–00:05 · fx_pass1_grid.jpg"),
      frame("grid", "辅助线组字", "grid", 0, "文字动效|构图练习", 3.5, "视频参考分析/14-ae-kinetic-type 00:12.20–00:16.80 · fx_pack_strip.jpg"),
      frame("prompt", "先图标后文字提示条", "prompt", 0, "操作提示|移动到下一关键帧", 2.8, "视频参考分析/14-ae-kinetic-type 06:30.20–06:31.70 / 06:42.60–06:43.90 · fx_pack_strip.jpg"),
      frame("tip", "口播旁黄色步骤字", "tip", 0, "步骤 02|补入过渡镜头", 2.4, "视频参考分析/16-vlog-edit-tutorial 02:42.5–02:44.5 / 03:53.1–03:55.0 · probe_titles.jpg")
    ] },
  { number: 9, name: "史料讲述", sources: "路易斯安那地图 / 征服史", palette: ["#272420","#fff4d8","#f4da4b"], lead: 0, defaultSec: 3,
    recipe: "地图先交代范围，再推到叙述地区。专名说出时标圈和方向，图版给原图与小出处，叙述结论回主镜头。圈线位置使用原图坐标。",
    parts: [
      frame("plate", "全屏史料与小出处", "archive-full", 1, "历史地图节选|出处：在这里填写", 3.8, "视频参考分析/06-spanish-conquest 13:49.9–13:54.2 · inserts_fullscreen.jpg"),
      frame("zoom", "地理尺度推近", "map-zoom", 1, "", 2.8, "视频参考分析/19-map-louisiana 19.8–21.8s · sheet_03.jpg"),
      frame("mark", "地点呼出圈线", "map-ring", 1, "目标区域", 3, "视频参考分析/19-map-louisiana 22.8–23.8s · sheet_03.jpg"),
      frame("year", "地图年代小角标", "map-year", 0, "1519|版图示意", 2.4, "视频参考分析/06-spanish-conquest 18:49.4 · inserts_fullscreen.jpg")
    ] }
]

export const e10FrameEffectId = (style: number, key: string): string => 'fx-e10-frame-' + style + '-' + key
