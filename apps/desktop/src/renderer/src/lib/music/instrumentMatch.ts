/**
 * 「一段描述 → 哪个 SoundFont 预设」的打分（纯函数，Node 里也能跑自检）。
 *
 * AI 的 add_track 传的是 "piano" / "弦乐" / "synth bass" 这种描述，而不同音色库里的预设名千差万别
 * （Fingered Bass / Bass 1 / E.Bass / 指弹贝斯）。所以不能只靠子串：
 * - 名字整词命中才算（bass 配 Synth Bass，不配 Bassoon 巴松管）；
 * - 描述对得上一个 GM 乐器族时，同族的预设加分，正好是那个 GM 编号的再加一点。
 */

/** 中文 / 英文乐器词 → 预设名里常见的词 + 对应的 GM 编号。从具体到笼统排（电钢 在 钢琴 前面、合成贝斯 在 贝斯 前面） */
export const INSTRUMENT_WORDS: ReadonlyArray<readonly [RegExp, readonly string[], number]> = [
  // 键盘
  [/电钢|电钢琴|rhodes|e\.?piano|epiano/i, ['electric piano', 'e.piano', 'epiano', 'rhodes', 'ep', 'wurli', '电钢'], 4],
  [/羽管键琴|大键琴|harpsichord/i, ['harpsichord', '羽管键琴'], 6],
  [/击弦古钢琴|clavinet|clavi/i, ['clavinet', 'clav'], 7],
  [/钢琴|piano/i, ['piano', 'grand', '钢琴'], 0],
  [/钢片琴|celesta/i, ['celesta', '钢片'], 8],
  [/钟琴|glock/i, ['glockenspiel', 'glock', '钟琴'], 9],
  [/八音盒|music ?box/i, ['music box', 'musicbox', '八音盒'], 10],
  [/颤音琴|vibra/i, ['vibraphone', 'vibes'], 11],
  [/马林巴|marimba/i, ['marimba', '马林巴'], 12],
  [/木琴|xylo/i, ['xylophone'], 13],
  [/管钟|钟声|tubular|chime|bell/i, ['tubular bells', 'tubular', 'chime', 'bell', '管钟'], 14],
  [/扬琴|dulcimer|santur/i, ['dulcimer', '扬琴'], 15],
  // 风琴类（「管风琴」「手风琴」「簧风琴」都含「风琴」，要排在通用的前面）
  [/教堂|管风琴|church|pipe ?organ/i, ['church organ', 'church', 'pipe organ', '管风琴'], 19],
  [/簧风琴|reed ?organ|harmonium/i, ['reed organ', 'harmonium', '簧风琴'], 20],
  [/手风琴|accordion|bandoneon/i, ['accordion', 'bandoneon', '手风琴'], 21],
  [/口琴|harmonica/i, ['harmonica', '口琴'], 22],
  [/风琴|organ/i, ['organ', '风琴'], 16],
  // 吉他
  [/尼龙|古典吉他|nylon/i, ['nylon', '尼龙'], 24],
  [/失真|distort/i, ['distortion', 'dist'], 30],
  [/过载|overdrive/i, ['overdrive', 'overdriven'], 29],
  [/闷音|palm ?mute|muted guitar/i, ['muted', 'mute'], 28],
  [/电吉他|electric guitar|clean guitar|jazz guitar/i, ['electric guitar', 'clean guitar', 'jazz guitar', 'clean', 'jazz'], 27],
  [/吉他|guitar/i, ['guitar', '吉他'], 25],
  // 贝斯（「倍大提琴」含「大提琴」，低音提琴排在大提琴前面）
  [/无品|fretless/i, ['fretless'], 35],
  [/击弦贝斯|slap/i, ['slap'], 36],
  [/合成贝斯|synth ?bass/i, ['synth bass', 'synbass', 'synth bs', '合成贝斯'], 38],
  [/低音提琴|倍大提琴|contrabass|double ?bass|upright ?bass/i, ['contrabass', 'double bass', 'upright bass', 'upright'], 43],
  // bassoon 里含 bass：巴松要排在通用的「贝斯」前面
  [/大管|巴松|bassoon/i, ['bassoon'], 70],
  [/贝斯|bass/i, ['bass', '贝斯'], 33],
  // 弦乐
  [/小提琴|violin/i, ['violin'], 40],
  [/中提琴|viola/i, ['viola'], 41],
  [/大提琴|cello/i, ['cello'], 42],
  [/震音|tremolo/i, ['tremolo'], 44],
  [/拨弦|拨奏|pizz/i, ['pizzicato', 'pizz'], 45],
  [/竖琴|harp/i, ['harp', '竖琴'], 46],
  [/定音鼓|timpani/i, ['timpani'], 47],
  [/合成弦乐|synth ?strings?/i, ['synth strings', 'synstrings', 'syn strings'], 50],
  [/弦乐|strings?/i, ['string', 'ensemble', '弦乐'], 48],
  [/合唱|人声|choir|aah|voice|ooh/i, ['choir', 'aahs', 'aah', 'voice', 'ooh', '合唱'], 52],
  [/齐奏|orchestra ?hit|stab/i, ['orchestra hit', 'orch hit', 'hit'], 55],
  // 铜管
  [/弱音小号|muted trumpet/i, ['muted trumpet', 'mute'], 59],
  [/小号|trumpet/i, ['trumpet', '小号'], 56],
  [/长号|trombone/i, ['trombone'], 57],
  [/大号|tuba/i, ['tuba'], 58],
  // english horn 里含 horn：英国管要排在圆号前面
  [/英国管|english ?horn|cor anglais/i, ['english horn', 'cor anglais'], 69],
  [/圆号|french ?horn|horn/i, ['french horn', 'horn'], 60],
  [/合成铜管|synth ?brass/i, ['synth brass', 'synbrass'], 62],
  [/铜管|brass/i, ['brass', '铜管'], 61],
  // 簧管
  [/高音萨克斯|soprano ?sax/i, ['soprano sax', 'soprano'], 64],
  [/次中音萨克斯|tenor ?sax/i, ['tenor sax', 'tenor'], 66],
  [/上低音萨克斯|baritone ?sax|bari ?sax/i, ['baritone sax', 'baritone', 'bari'], 67],
  [/萨克斯|sax/i, ['sax', 'saxophone', 'alto'], 65],
  [/双簧管|oboe/i, ['oboe'], 68],
  [/单簧管|clarinet/i, ['clarinet', '单簧管'], 71],
  // 笛（「竹笛」「笛子」这些通用的放最后）
  [/短笛|piccolo/i, ['piccolo'], 72],
  [/竖笛|recorder/i, ['recorder'], 74],
  [/排箫|pan ?flute/i, ['pan flute', 'panflute'], 75],
  [/吹瓶|bottle/i, ['bottle', 'blown bottle'], 76],
  [/尺八|箫|shakuhachi/i, ['shakuhachi'], 77],
  [/口哨|whistle/i, ['whistle'], 78],
  [/陶笛|埙|ocarina/i, ['ocarina'], 79],
  [/长笛|笛子|竹笛|笛|flute/i, ['flute', '长笛'], 73],
  // 合成器
  [/方波|square/i, ['square', '方波'], 80],
  [/锯齿|saw/i, ['saw', 'sawtooth', '锯齿'], 81],
  [/主音|lead/i, ['lead', '主音'], 81],
  [/新世纪|new ?age|fantasia/i, ['new age', 'fantasia'], 88],
  [/扫频|sweep/i, ['sweep'], 95],
  [/光环|halo/i, ['halo'], 94],
  [/温暖|warm/i, ['warm'], 89],
  [/铺底|pad|氛围/i, ['pad', '铺底', 'warm', 'atmosphere'], 89],
  // 民族
  [/西塔尔|sitar/i, ['sitar'], 104],
  [/班卓|banjo/i, ['banjo'], 105],
  [/琵琶|三味线|shamisen/i, ['shamisen'], 106],
  [/古筝|筝|koto/i, ['koto'], 107],
  [/卡林巴|拇指琴|kalimba|mbira/i, ['kalimba'], 108],
  [/风笛|bag ?pipe/i, ['bagpipe', 'bag pipe'], 109],
  [/二胡|民间提琴|fiddle/i, ['fiddle'], 110],
  [/唢呐|shanai|shehnai|suona/i, ['shanai', 'shehnai'], 111],
  // 有音高的打击乐
  [/阿哥哥|agogo/i, ['agogo'], 113],
  [/钢鼓|steel ?drums?|steel ?pan/i, ['steel drums', 'steel drum'], 114],
  [/木鱼|wood ?block/i, ['woodblock'], 115],
  [/太鼓|taiko/i, ['taiko'], 116],
  [/旋律嗵鼓|melodic ?tom/i, ['melodic tom'], 117]
]

/**
 * 整词匹配（name 要先转小写）。复数也算（string → Strings、pad → Pads），bass → Bassoon 不算。
 * 中文词不讲词边界，包含就算。
 */
export function wordMatch(name: string, word: string): boolean {
  const w = word.trim().toLowerCase()
  if (!w) return false
  if (/[^\x00-\x7f]/.test(w)) return name.includes(w)
  for (let from = 0; ;) {
    const at = name.indexOf(w, from)
    if (at < 0) return false
    const before = at === 0 ? '' : name[at - 1]
    let end = at + w.length
    if (name[end] === 's' && !/[a-z]/.test(name[end + 1] ?? '')) end += 1
    if (!/[a-z]/.test(before) && !/[a-z]/.test(name[end] ?? '')) return true
    from = at + 1
  }
}

/** 描述对应的 GM 编号（对不上返回 undefined） */
export function gmProgramFor(text: string): number | undefined {
  return INSTRUMENT_WORDS.find(([re]) => re.test(text))?.[2]
}

export type MatchEntry = { name: string; bank: number; program: number; family: string }

/** 泛指「一套鼓」的说法（不点名哪套） */
const GENERIC_DRUM = /^(鼓|鼓组|架子鼓|爵士鼓|打击乐|drums?|drum ?kit|kit|percussion)$/i
/** 描述里带「鼓」这类字，或者点了鼓件（底鼓、军鼓、踩镲…） */
const DRUM_WORD = /鼓|打击乐|底鼓|军鼓|踩镲|drum|kit|percussion|kick|snare|hi-?hats?/i
/** 有音高的打击乐：名字带「鼓」，但在 GM 里是普通音色（钢鼓 114、太鼓 116、定音鼓 47、旋律嗵鼓 117） */
const PITCHED_PERCUSSION = /钢鼓|steel ?(drums?|pan)|太鼓|taiko|定音鼓|timpani|旋律嗵鼓|melodic ?toms?/i

/**
 * 这段描述要的是不是一套鼓（鼓组，bank 128）：
 * 「鼓」「drums」「808 鼓」「电子鼓」「bass drum」是；「钢鼓」「太鼓」「定音鼓」「Steel Drums」不是 ——
 * 它们是有音高的普通音色，不该被分进鼓组池、标成鼓轨。
 */
export function wantsDrumKit(text: string): boolean {
  const raw = text.trim()
  if (!raw) return false
  if (GENERIC_DRUM.test(raw)) return true
  if (PITCHED_PERCUSSION.test(raw)) return false
  return DRUM_WORD.test(raw)
}

/** 预设和一段描述有多像（0 = 不相关，越大越像） */
export function matchScore(entry: MatchEntry, query: string): number {
  const raw = query.trim()
  const q = raw.toLowerCase()
  if (!q) return 1
  const name = entry.name.toLowerCase()
  let score = 0
  if (name === q) score = 100
  else if (wordMatch(name, q)) score = 60
  else if (name.includes(q)) score = 15
  if (entry.family.includes(raw)) score = Math.max(score, 30)
  // 只说「鼓」「drums」这种泛指：鼓组排第一（不然名字里带「鼓」的定音鼓、钢鼓、太鼓会抢在前面）
  if (DRUM_WORD.test(raw) && entry.bank === 128) {
    score = Math.max(score, GENERIC_DRUM.test(raw) ? 90 : 45)
    // 「808 鼓」「电子鼓」「jazz drums」：除了泛指的鼓字，还有别的词对上了这套鼓组的名字 → 排在别的鼓组前面
    if (raw.split(/[\s,，、/]+/).some((w) => w && !GENERIC_DRUM.test(w) && wordMatch(name, w))) score += 10
  }
  // 只认第一个对上的乐器词（表是从具体到笼统排的）
  const hit = INSTRUMENT_WORDS.find(([re]) => re.test(raw))
  if (hit && entry.bank !== 128) {
    const [, words, program] = hit
    const sameFamily = Math.floor(entry.program / 8) === Math.floor(program / 8)
    if (words.some((w) => wordMatch(name, w))) score = Math.max(score, sameFamily ? 70 : 35)
    else if (entry.program === program) score = Math.max(score, 55)
    else if (sameFamily) score = Math.max(score, 25)
    if (score > 0 && entry.program === program) score += 5
  }
  return score
}
