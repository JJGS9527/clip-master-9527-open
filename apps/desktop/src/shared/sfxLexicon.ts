/**
 * 音效的联想：中文说法 → 英文检索词。
 *
 * 联网音效库（Openverse 的 Freesound、维基共享资源）的标签几乎全是英文，模型和用户写的却常是「快门声」「下雨」「键盘声」，
 * 拿中文去搜基本是零条。和画面的联想词库（footageLexicon.ts）一个思路：认出说的是什么声音，换成音效库里的叫法；
 * 一个说法可以联想几种声音（「咖啡馆」→ cafe ambience；「做饭」→ sizzling frying、knife chopping）。
 *
 * 纯函数，主进程 search_web_sfx 和渲染进程 list_sfx（内置音效按标签找）共用。
 */

/** [中文说法, 英文检索词…]：短语在前，单字的放后面（单字只在很短的检索词里才可靠） */
const SFX_WORDS: Array<[RegExp, string[]]> = [
  [/快门|拍照声|咔嚓一声/, ['camera shutter']],
  [/收银|结账|收款|到账/, ['cash register']],
  [/硬币|金币/, ['coins']],
  [/键盘|打字/, ['keyboard typing']],
  [/鼠标|点击声/, ['mouse click']],
  [/敲门/, ['door knock']],
  [/开门|关门|门响/, ['door open close']],
  [/脚步|走路声/, ['footsteps']],
  [/掌声|鼓掌/, ['applause']],
  [/笑声|大笑|哄笑/, ['laughter']],
  [/欢呼|喝彩/, ['crowd cheering']],
  [/心跳/, ['heartbeat']],
  [/时钟|滴答|钟表/, ['clock ticking']],
  [/闹钟/, ['alarm clock']],
  [/电话|来电|手机铃/, ['phone ringing']],
  [/消息|提示音|通知/, ['notification']],
  [/下雨|雨声|雨天/, ['rain']],
  [/打雷|雷声|雷雨/, ['thunder']],
  [/风声|刮风|大风/, ['wind']],
  [/海浪|浪花|海边/, ['ocean waves']],
  [/溪流|流水|水流/, ['stream water']],
  [/倒咖啡|冲咖啡|手冲/, ['pouring coffee', 'pouring liquid']],
  [/倒茶|斟茶|泡茶|沏茶/, ['pouring tea', 'pouring liquid']],
  [/倒酒|斟酒|倒啤酒|倒红酒/, ['pouring drink', 'pouring liquid']],
  [/倒水|滴水|水滴/, ['water pouring', 'water drop']],
  [/鸟叫|鸟鸣|鸟声/, ['birds chirping']],
  [/虫鸣|蟋蟀|蝉鸣/, ['crickets', 'cicada']],
  [/狗叫|犬吠/, ['dog bark']],
  [/猫叫|喵/, ['cat meow']],
  [/篝火|火堆|柴火|噼啪/, ['campfire crackling']],
  [/爆炸/, ['explosion']],
  [/枪声|开枪/, ['gunshot']],
  [/警笛|警报/, ['siren']],
  [/汽车|车流|马路/, ['car passing', 'traffic']],
  [/喇叭|鸣笛/, ['car horn']],
  [/刹车/, ['car brakes']],
  [/地铁|火车/, ['train']],
  [/飞机/, ['airplane']],
  [/咖啡机|磨豆/, ['espresso machine', 'coffee grinder']],
  [/煎|炒菜|滋滋|油锅/, ['sizzling frying']],
  [/切菜|菜刀/, ['knife chopping']],
  // 泛说「做饭」排在具体的做菜声后面：「厨房里切菜」先出切菜声
  [/做饭|下厨|烹饪|厨房/, ['sizzling frying', 'knife chopping', 'kitchen ambience']],
  [/开瓶|气泡|汽水|可乐/, ['bottle opening fizz']],
  [/碰杯|干杯|玻璃杯/, ['glass clink']],
  [/翻书|书页/, ['page turn']],
  [/写字|铅笔|钢笔/, ['pencil writing']],
  [/撕纸|纸张/, ['paper']],
  [/拉链/, ['zipper']],
  [/嗖|转场|划过|呼啸|甩/, ['whoosh']],
  [/叮咚|叮|铃铛/, ['ding', 'bell']],
  [/按钮|开关/, ['click']],
  [/喝水|吞咽/, ['gulp drinking']],
  [/吃东西|咀嚼|咬一口|脆/, ['eating crunch']],
  [/人群|嘈杂|人声/, ['crowd chatter']],
  [/上课铃|学校铃|下课铃/, ['school bell']],
  [/办公室/, ['office ambience']],
  [/咖啡馆|咖啡店|餐厅/, ['cafe ambience']],
  [/森林|树林|山里/, ['forest ambience']],
  [/城市|街道|街头/, ['city ambience']],
  [/夜晚|夜里|深夜/, ['night ambience']],
  [/科技感|科幻|未来感|全息/, ['sci-fi interface', 'futuristic beep']],
  [/故障|电流|滋啦|信号/, ['glitch', 'electric buzz']],
  [/魔法|闪光|亮晶晶|闪闪/, ['magic sparkle']],
  [/错误|失败|答错/, ['error buzzer']],
  [/成功|完成|答对|胜利/, ['success chime']],
  [/拳|打斗|击打/, ['punch hit']],
  [/摔|跌倒|撞击|砸/, ['thud impact']],
  [/玻璃碎|打碎/, ['glass breaking']],
  [/烟花/, ['fireworks']],
  [/婴儿|宝宝哭/, ['baby crying']],
  [/打鼾|呼噜/, ['snoring']],
  [/叹气/, ['sigh']],
  [/雨/, ['rain']],
  [/雷/, ['thunder']],
  [/鸟/, ['birds chirping']],
  [/狗/, ['dog bark']],
  [/猫/, ['cat meow']]
]

const CJK = /[\u3400-\u9fff]/

/**
 * 一条音效检索词 → 实际去搜的几条英文词（最多 max 条）。
 * 本来就是英文的原样返回；中英混写的（「叮 ding」）英文部分排第一；一个都认不出就原样返回（维基上偶尔有中文标题）。
 */
export function sfxQueries(query: string, max = 3): string[] {
  const text = String(query ?? '').trim()
  if (!text) return []
  if (!CJK.test(text)) return [text]
  const latin = text
    .replace(/[\u3400-\u9fff\u3000-\u303f\uff00-\uffef]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const out: string[] = latin && /[a-z]{2,}/i.test(latin) ? [latin] : []
  // 单字的那几条只在前面一条都没认出来时才用（「下雨」已经认成 rain 了，不用再拿「雨」认一遍）
  const phraseHits = SFX_WORDS.filter(([pattern]) => pattern.source.length > 1 && pattern.test(text))
  const hits = phraseHits.length ? phraseHits : SFX_WORDS.filter(([pattern]) => pattern.test(text))
  for (const [, words] of hits) for (const word of words) if (!out.includes(word)) out.push(word)
  return (out.length ? out : [text]).slice(0, max)
}

/**
 * 环境声 / 氛围铺底（雨、风、海浪、街道、咖啡馆…）：要的是十几秒到几分钟的一整段，不是一两秒的单发音效。
 * 车声、雷声不算（「汽车」多半要的是一次驶过，「打雷」多半要的是一声炸雷）。
 */
const AMBIENT = /\b(rain|wind|ocean|waves|stream|crickets|cicada|crackling|chatter|ambien\w*|room\s*tone|birds|forest|nature)\b/i

/**
 * 这组检索词（sfxQueries 的结果）要的是不是环境声：搜索时放宽时长上限、长的排前。
 * 只看第一条（最主要的那个声音）：「厨房里切菜」第一条是 knife chopping，后面补的 kitchen ambience 不算。
 */
export function sfxIsAmbient(queries: string[]): boolean {
  return AMBIENT.test(queries[0] ?? '')
}
