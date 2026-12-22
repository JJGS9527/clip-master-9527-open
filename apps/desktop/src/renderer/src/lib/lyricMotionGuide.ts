/**
 * mg_reference topic=lyrics：歌词动效（make_lyric_motion）的参考内容。
 *
 * 清单从 shared/lyricCatalog.ts 读（和引擎 resources/mg/kit/lyric.js 的注册表一一对应），
 * 这里只负责怎么讲给模型听：先讲「时间从哪来」（最容易出错的一步），再讲主题和模板，最后给几条常见用法。
 */
import {
  LYRIC_GROUPS,
  LYRIC_GROUP_HINT,
  LYRIC_GROUP_ZH,
  LYRIC_MOODS,
  LYRIC_PARTS,
  LYRIC_THEMES,
  type LyricGroup
} from '../../../shared/lyricCatalog'

const OVERVIEW = `# 歌词动效（make_lyric_motion）

歌词 MV / 文字快闪 / 口播大字：一句歌词切成几个镜头，每个镜头一套版式 + 入场 + 停留 + 退场 + 运镜 + 装饰，
底下再铺一层一直在走的背景层、切镜那一下给一个转场。做成一个 MG 场景（之后 preview_mg_scene / render_mg_scene 照常用）。
引擎是自研的（resources/mg/kit/lyric.js），纯 Canvas 画，确定性渲染，中文排版（按词断行、虚词缩小、竖排右起、标点不出现在行首）都在引擎里做好了。

## 一帧画面由七层组成（「有没有设计感」就差在中间这几层）
1. **背景层**（14 套：流光 / 巨字残影 / 声波 / 光束 / 浮尘 / 水墨 / 圆环 / 斜纹 / 扫描线 / 纸片 / 光斑 / 暗角 / 网格 / 纯底）
   —— 按段落换一套，和歌词无关、一直在动，踩拍和响度会让它跳。
2. **垫底层**（7 套：巨字 / 见切整句 / 巨大数字 / 重复行墙 / 同心回声 / 色块底板）
   —— 和底色只差 14% 对比的超大字，0.6~1.05 倍画幅、出血裁切。**这是画面不空的关键**：
   同一句歌词画两遍，一遍巨大垫底、一遍小而清楚，最大最小字号差十倍以上，层级一下就出来了。
   垫上了之后主歌词会自动压到 H*0.12~0.17 并让到一侧（固定边距、左对齐轴）。
3. **字**（39 个版式 × 28 入场 × 12 停留 × 18 退场）+ 跟唱填色
4. **色差残影**：主文字错开几像素、换成两个主题色各画一遍，爆点上明显、安静的句子几乎看不见。
5. **装饰**（14 种：方括号 / 准星 / 箭头 / 胶带 / 涂画 / 刻度 / 圆圈 / 印章 / 四角标记…）
6. **标注层**（6 套：行号 / 时间码 / 侧注 / 引出线 / 角标组）—— 等宽小字 + 一条从 0 长到满的细线，
   把主文字锁在一条轴线上。一帧有没有这层，区别是「排过版」和「打了行字」。
7. **画框层 HUD + 后处理**：四角 L 标记、片名、闪烁 REC 点、时间码、第几句 / 共几句、进度条；
   再加泛光 / 扫描线 / 暗角 / 颗粒。hud:false 可以关掉（叠加 / 绿幕模式本来就不画）。
8. **运镜 + 转场**（12 种运镜，15 种转场）。重拍那一下还会整屏闪一下 / 横切错位 / 反色。

**跟唱填色（卡拉OK）**：整句先摆好、唱到哪个字就把那个字填成亮色 —— 歌词 MV 最标志性的处理，引擎会自动给一部分句子用
（layout:"跟唱行" 是专门做这个的版式；lines:[{ line:2, fill:true }] 点名某句要；fill:false 整支片子都不要）。

## 四样「不像模板」的处理（引擎自动排，也可以点名）
- **字符衔接（morph）**：切下一镜时，和上一镜相同的字不重新入场，而是从旧位置滑到新位置、顺带改大小和角度；
  上一镜多出来的字原地下沉、纵向拉长、模糊掉，像融化。句内分镜几乎每次都给（整句按位置滑），
  换句时只要有重复的字（副歌、重复的词）也会给。某句不要：lines:[{ line:3, morph:false }]。
  morph 和转场二选一 —— 两个一起上画面会乱，引擎自己让开。
- **碎片级动画**：引擎把字形渲到离屏、按像素连通域拆成偏旁级的碎片（最多 8 块，面积太小的并进邻居），
  再按碎片各自做动画，画的时候是「裁剪 + 原字号描字」，所以 500px 的巨字也不会糊。
  入场 "分解集合" / "笔画依次"，退场 "爆散" / "笔画坠落"。独体字 / 标点 / 西文拆不开，会自动退回整字动画。
- **两帧合成转场**："直线擦过" / "整屏推走" / "圆形揭开" / "百叶" / "叠化" —— 真的把上一镜的最后一帧和这一镜的当前帧
  各渲一张离屏再合成，所以转场中间**看得见上一镜的画面**，不是叠一层色块糊过去。（透明 / 绿幕模式下退回普通转场。）
- **满版词云**（layout:"满版词云"）：中间一句主歌词压住全场，上下八九行词墙从画幅外铺到画幅外、行字号差三四倍，
  一帧三四十个元素、从中心往外一圈圈弹出来。画面最满的一种版式。

## 第一件事：字幕的时间从哪来（对不上歌声就白做）
工具按这个顺序取时间，返回里的「对时」字段会说清楚用的是哪一种：
1. **时间线上的字幕**（source="subtitles"，默认）：每条字幕的起止就是这句歌词的起止 —— 最准。
   歌是人唱的，先 transcribe_media 转写这首歌 → add_subtitles_from_transcript 落成字幕，再调这个工具。
2. **带时间的歌词**：lyrics 里每行带 [mm:ss.xx]（标准 LRC，一行多个时间标签也认）。按歌曲文件的时间算，
   片段剪过头尾 / 变过速都会换算到时间线上。
3. **贴的歌词 + 转写**：lyrics 没有时间，但这首歌 transcribe_media 过 —— 按词级转写逐字对齐
   （转写有错字也能对上，返回里给每句的匹配率；低于 60% 的句子会提醒你去核对）。
4. **什么都没有**：按字数和拍子估着排，**不跟歌声**。返回里会明确提醒，别拿去交付。

## 提前量（字看起来「慢半拍」就调这个）
眼睛读一行字要时间，字和声音同一帧出现，看起来就是字慢了。所以每句整体**比歌声早 0.2 秒**出现（尾巴不动，显示时间变长）。
觉得还慢就 leadSec:0.3；觉得抢在歌声前面就 leadSec:0.1 或 0。这是整条链上唯一一处动时间的地方，返回里的「提前量」会写明。

## 歌在哪
时间线上和这一段重叠最多的音频片段（也可以 audioClipId 点名）。解码一次算出 BPM、拍子网格和响度：
句内分镜的切点会吸到拍点上（±0.1 秒），「随拍脉动」「随拍缩放」「圆环」「随拍推进」跟着拍子和响度走。
每句的起止时间**不会**被拍子挪动（只有提前量会整体前移）。

## 歌词里能写的标记（source="lyrics"）
- 一行一句；**空行 = 分段**（同一段用同一套版式，副歌第二次出现沿用第一次的镜头）
- \`[00:12.34]\` 行首时间（LRC）
- \`*词*\` 这个词是重点（引擎挑有冲击力的版式、加装饰）
- 行尾 \`!\` 这句是重拍（一镜到底 + 砸下 / 卡点，镜头给额外冲击）
- \`[间奏 8]\` 空 8 秒的间奏（只有背景和装饰在动）；\`[间奏]\` 默认 4 秒
- \`歌词|注释\` 竖线后面是小注（配合「注记小字」版式；也用来放翻译、拼音）
- 行首 \`#\` 整行不要

## 主题（10 套，中文审美）
theme 传中文名 / 键名都行，也可以直接说情绪（「国风」「燃一点」「清冷」「夜景」「可爱」「高级」），会挑对应的一套。
不传就按种子随机挑一套 —— 同一个 seed 永远同一套排法，改几个字不会换脸；要换一套 reroll:true。

## 叠加到口播画面上
background:"transparent" 渲染成带透明通道的视频放上层轨（浅底主题会自动换成深底的，不然字看不清），
再加 avoidCenter:true 把字排到画面上下 / 左右，给人物让出中间。绿幕 / 黑底给外部软件用：background:"green" / "black"。

## 逐句指定
lines:[{ line:3, layout:"反白镂空", enter:"爆入", exit:"闪白消失", hold:"颤抖", cam:"快推", trans:"色块扫过", decor:["方括号"], cuts:2, fill:true, hit:true, morph:false, note:"小注" }]
line 是第几句（1 起，不算间奏）；部件名中文或键名都认；cuts = 这句切几个镜头（1–6）；fill = 这句要不要跟唱填色；
morph = 这句要不要字符衔接（true 强制、false 不要；不写 = 引擎自己判断）。
各组有哪些：mg_reference({ topic:"lyrics", name:"layout" | "enter" | "hold" | "exit" | "cam" | "decor" | "bg" | "trans" | "theme" })。

## 其它参数
- leadSec：提前量，默认 0.2（见上）
- bg："声波" / "巨字残影" / "流光"… 点名背景层（不传 = 按段落自动挑，和主题搭）
- fill:false 整支片子都不要跟唱填色
- hud:false 不要画框层（四角标记 / REC / 时间码 / 进度条）—— 想要干净大字的时候关掉
- 某句要 / 不要垫底和标注：lines:[{ line:2, under:"巨字", meta:"行号" }]，不要就写 under:"不垫" / meta:"不标"
- koma：动作帧率。12 一拍二（默认，手绘 / 定格感）/ 8 一拍三（更顿）/ 0 每帧都动（丝滑，渲染慢一点）
- dense:true 镜头切得更碎（一句 1 秒一镜，快歌 / 说唱用）
- centerDir:"tb" | "lr" 配合 avoidCenter，让出中间的方向
- title / artist：开头的标题卡（第一句开口前有 1.6 秒以上才会出；不给就用歌曲文件名）
- render:true 直接接着渲染（默认放回歌曲在时间线上的位置、无声，声音就是时间线上那首歌）

## 想要更「不一样」的时候
- reroll:true 换一套随机排法（同一个 sceneId 反复调，每次都是新的版式 / 垫底 / 背景 / 转场组合）
- 换主题比换部件有效：10 套主题的配色、字体档位、偏好模板都不一样
- **觉得画面空、像 PPT**：这几个版式自己就把一帧摆满了 —— "满版词云" / "见切大字" / "一字压底" / "海报" / "字幕带" / "级数递增" / "帯遮挡"；
  或者给普通版式配垫底层 under:"巨字" / "见切整句" / "重复行墙"（主歌词会自动压小让位，靠字号差撑层级）
- 某几句点名狠一点的组合：layout:"反白镂空" / "放射单字" / "拼贴字" + enter:"爆入" / "分解集合" / "故障闪入" + exit:"爆散" + trans:"整屏推走"
- 慢歌反过来：layout:"弧形" / "倒影" / "信纸" + enter:"遮罩上推" + hold:"浮动" + bg:"水墨" / "浮尘" + meta:"侧注"

## 构图上为什么这么设计（照着做就不会空）
1. 一帧至少 5 个元素：主歌词 + 垫底巨字（或回声 / 行墙）+ 等宽小字 2 枚 + 一条细线 + 一个 accent 形。
2. 字号要两头跑：要么主歌词自己撑到 H*0.34~0.5 当主角，要么压到 H*0.12~0.17 配一个十倍大的垫底。
   **中间那档（H*0.2~0.3 居中、没有垫底、没有小字）最不好看** —— 既不大气也不精致，这就是「单调」的来源。
3. 留白是算出来的：固定边距 W*0.07，强左对齐轴，剩下的空白用一个 accent 圆或粗条压住对角。

## 典型流程
1. 歌放上时间线（音频轨）→ transcribe_media 转写 →（可选）add_subtitles_from_transcript
2. make_lyric_motion({ theme:"国潮红" })（贴歌词就加 source:"lyrics", lyrics:"…"）
3. 看返回的抽帧和逐句镜头清单；不满意同一个 sceneId 再调（reroll:true / 换 theme / lines 指定某句）
4. render_mg_scene({ sceneId })；长歌传 wait:false 后台渲染，wait_mg_renders 取结果`

const themeLines = (): string[] => LYRIC_THEMES.map((t) => `- ${t.name}（${t.key}）${t.dark ? '[深底浅字，可做叠加层]' : '[浅底深字]'}：${t.desc}`)

const moodLines = (): string[] => LYRIC_MOODS.map((m) => `- ${m.name}：说「${m.words.slice(0, 4).join('」「')}」→ ${m.themes.map((k) => LYRIC_THEMES.find((t) => t.key === k)?.name ?? k).join(' / ')}`)

const groupLines = (group: LyricGroup): string[] => LYRIC_PARTS[group].map((p) => `- ${p.name}（${p.key}）${p.desc ? `：${p.desc}` : ''}`)

const ALIAS: Array<[RegExp, LyricGroup | 'theme']> = [
  [/^(layout|版式|排版|布局)$/i, 'layout'],
  [/^(enter|enters|入场|进场|出现)$/i, 'enter'],
  [/^(hold|停留|保持|待机)$/i, 'hold'],
  [/^(exit|exits|退场|消失|离场)$/i, 'exit'],
  [/^(cam|camera|运镜|镜头)$/i, 'cam'],
  [/^(decor|decors|装饰|点缀)$/i, 'decor'],
  [/^(bg|bgs|background|背景|底层)$/i, 'bg'],
  [/^(trans|transition|转场|切换)$/i, 'trans'],
  [/^(under|unders|垫底|衬底|巨字)$/i, 'under'],
  [/^(meta|metas|标注|小字|元数据)$/i, 'meta'],
  [/^(theme|themes|主题|风格|配色|mood|情绪)$/i, 'theme']
]

/** topic=lyrics：不带 name 给总览 + 主题 + 各组概览；带 name 给那一组的完整清单 */
export function lyricsReference(name?: string, query?: string): Record<string, unknown> {
  const want = (name || query || '').trim()
  const hit = want ? ALIAS.find(([re]) => re.test(want))?.[1] : undefined
  if (hit === 'theme') {
    return {
      ok: true,
      topic: 'lyrics',
      name: 'theme',
      主题: themeLines(),
      情绪词: moodLines(),
      用法: 'make_lyric_motion({ theme: "国潮红" })；叠加层（background 不是 normal）只会用深底主题'
    }
  }
  if (hit) {
    return {
      ok: true,
      topic: 'lyrics',
      name: hit,
      [LYRIC_GROUP_ZH[hit]]: groupLines(hit),
      说明: LYRIC_GROUP_HINT[hit],
      用法:
        hit === 'bg'
          ? 'make_lyric_motion({ bg: "声波" })（背景按段落走，不按句指定）'
          : `make_lyric_motion({ lines: [{ line: 1, ${hit}: "${LYRIC_PARTS[hit][1]?.name ?? LYRIC_PARTS[hit][0].name}" }] })${hit === 'decor' ? '（decor 可以给数组）' : ''}`
    }
  }
  if (want) {
    const w = want.toLowerCase()
    const found: Record<string, string[]> = {}
    for (const group of LYRIC_GROUPS) {
      const list = LYRIC_PARTS[group].filter((p) => p.name.includes(want) || p.key.toLowerCase().includes(w) || (p.desc ?? '').includes(want))
      if (list.length) found[LYRIC_GROUP_ZH[group]] = list.map((p) => `${p.name}（${p.key}）${p.desc ? `：${p.desc}` : ''}`)
    }
    const themes = LYRIC_THEMES.filter((t) => t.name.includes(want) || t.key.toLowerCase().includes(w) || t.desc.includes(want))
    if (themes.length) found['主题'] = themes.map((t) => `${t.name}（${t.key}）：${t.desc}`)
    if (Object.keys(found).length) return { ok: true, topic: 'lyrics', 查: want, 命中: found }
  }
  return {
    ok: true,
    topic: 'lyrics',
    content: OVERVIEW,
    主题: themeLines(),
    情绪词: moodLines(),
    模板: Object.fromEntries(
      LYRIC_GROUPS.map((group) => [
        `${LYRIC_GROUP_ZH[group]}（${LYRIC_PARTS[group].length}）`,
        `${LYRIC_GROUP_HINT[group]}：${LYRIC_PARTS[group].map((p) => p.name).join('、')}`
      ])
    ),
    细节: 'mg_reference({ topic:"lyrics", name:"layout" }) 看某一组的完整说明；name:"theme" 看主题和情绪词'
  }
}
