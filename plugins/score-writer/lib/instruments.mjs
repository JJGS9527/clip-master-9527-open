/**
 * 乐器表：谱号、谱表数、移调、常用音域、MusicXML 的音色 id 和 GM 音色号。
 *
 * 乐谱里存的一律是**实际音高**（音乐会音高）：AI 按实际音高想和声最不容易错。
 * 导出 MusicXML 时，移调乐器（单簧管、小号、萨克斯、圆号）和八度移调乐器（吉他、低音提琴、贝斯）
 * 换成记谱音高并写 <transpose>，MuseScore 打开后读谱和发声都对。
 *
 * range：常用音域（实际音高，MIDI 键号），写出去的音超出时 write-measures 给提醒。
 * family：面板试听用的发声方式。
 */

const G = { sign: 'G', line: 2 }
const F = { sign: 'F', line: 4 }
const C3 = { sign: 'C', line: 3 }
const G8vb = { sign: 'G', line: 2, octave: -1 }

/** transpose：记谱音高 = 实际音高 + 这个音程（diatonic 音级、chromatic 半音）；导出时写成反方向的 <transpose> */
export const INSTRUMENTS = {
  piano: { label: '钢琴', name: 'Piano', clefs: [G, F], range: [21, 108], sound: 'keyboard.piano', program: 1, family: 'keys' },
  'electric-piano': { label: '电钢琴', name: 'Electric Piano', clefs: [G, F], range: [28, 103], sound: 'keyboard.piano.electric', program: 5, family: 'keys' },
  organ: { label: '风琴', name: 'Organ', clefs: [G, F], range: [36, 96], sound: 'keyboard.organ', program: 20, family: 'organ' },
  harp: { label: '竖琴', name: 'Harp', clefs: [G, F], range: [24, 103], sound: 'pluck.harp', program: 47, family: 'pluck' },
  guzheng: { label: '古筝', name: 'Guzheng', clefs: [G, F], range: [38, 86], sound: 'pluck.guzheng', program: 108, family: 'pluck' },
  voice: { label: '人声', name: 'Voice', clefs: [G], range: [57, 79], sound: 'voice.vocals', program: 53, family: 'voice' },
  soprano: { label: '女高音', name: 'Soprano', clefs: [G], range: [60, 81], sound: 'voice.soprano', program: 53, family: 'voice' },
  alto: { label: '女低音', name: 'Alto', clefs: [G], range: [55, 74], sound: 'voice.alto', program: 53, family: 'voice' },
  tenor: { label: '男高音', name: 'Tenor', clefs: [G8vb], range: [48, 69], sound: 'voice.tenor', program: 53, family: 'voice' },
  bass: { label: '男低音', name: 'Bass', clefs: [F], range: [40, 62], sound: 'voice.bass', program: 53, family: 'voice' },
  violin: { label: '小提琴', name: 'Violin', clefs: [G], range: [55, 93], sound: 'strings.violin', program: 41, family: 'bowed' },
  viola: { label: '中提琴', name: 'Viola', clefs: [C3], range: [48, 81], sound: 'strings.viola', program: 42, family: 'bowed' },
  cello: { label: '大提琴', name: 'Violoncello', clefs: [F], range: [36, 76], sound: 'strings.cello', program: 43, family: 'bowed' },
  contrabass: { label: '低音提琴', name: 'Contrabass', clefs: [F], range: [28, 55], sound: 'strings.contrabass', program: 44, family: 'bowed', transpose: { diatonic: 7, chromatic: 12 } },
  erhu: { label: '二胡', name: 'Erhu', clefs: [G], range: [62, 88], sound: 'strings.erhu', program: 111, family: 'bowed' },
  flute: { label: '长笛', name: 'Flute', clefs: [G], range: [60, 93], sound: 'wind.flutes.flute', program: 74, family: 'flute' },
  dizi: { label: '笛子', name: 'Dizi', clefs: [G], range: [67, 98], sound: 'wind.flutes.di-zi', program: 73, family: 'flute' },
  oboe: { label: '双簧管', name: 'Oboe', clefs: [G], range: [58, 89], sound: 'wind.reed.oboe', program: 69, family: 'reed' },
  clarinet: { label: '单簧管（降B）', name: 'Clarinet in B♭', clefs: [G], range: [50, 89], sound: 'wind.reed.clarinet.bflat', program: 72, family: 'reed', transpose: { diatonic: 1, chromatic: 2 } },
  bassoon: { label: '大管', name: 'Bassoon', clefs: [F], range: [34, 72], sound: 'wind.reed.bassoon', program: 71, family: 'reed' },
  'alto-sax': { label: '中音萨克斯（降E）', name: 'Alto Saxophone', clefs: [G], range: [49, 80], sound: 'wind.reed.saxophone.alto', program: 66, family: 'reed', transpose: { diatonic: 5, chromatic: 9 } },
  'tenor-sax': { label: '次中音萨克斯（降B）', name: 'Tenor Saxophone', clefs: [G], range: [44, 75], sound: 'wind.reed.saxophone.tenor', program: 67, family: 'reed', transpose: { diatonic: 8, chromatic: 14 } },
  trumpet: { label: '小号（降B）', name: 'Trumpet in B♭', clefs: [G], range: [52, 82], sound: 'brass.trumpet.bflat', program: 57, family: 'brass', transpose: { diatonic: 1, chromatic: 2 } },
  horn: { label: '圆号（F）', name: 'Horn in F', clefs: [G], range: [35, 77], sound: 'brass.french-horn', program: 61, family: 'brass', transpose: { diatonic: 4, chromatic: 7 } },
  trombone: { label: '长号', name: 'Trombone', clefs: [F], range: [40, 72], sound: 'brass.trombone', program: 58, family: 'brass' },
  tuba: { label: '大号', name: 'Tuba', clefs: [F], range: [26, 58], sound: 'brass.tuba', program: 59, family: 'brass' },
  guitar: { label: '吉他', name: 'Guitar', clefs: [G8vb], range: [40, 83], sound: 'pluck.guitar.acoustic', program: 25, family: 'pluck' },
  'electric-guitar': { label: '电吉他', name: 'Electric Guitar', clefs: [G8vb], range: [40, 86], sound: 'pluck.guitar.electric', program: 28, family: 'pluck' },
  'bass-guitar': { label: '电贝斯', name: 'Electric Bass', clefs: [F], range: [28, 60], sound: 'pluck.bass.electric', program: 34, family: 'pluck', transpose: { diatonic: 7, chromatic: 12 } },
  pipa: { label: '琵琶', name: 'Pipa', clefs: [G], range: [45, 86], sound: 'pluck.pipa', program: 108, family: 'pluck' }
}

export const INSTRUMENT_IDS = Object.keys(INSTRUMENTS)

/** 中文名 / 英文名 / 常见叫法 → 乐器 id */
const ALIASES = {
  钢琴: 'piano',
  电钢: 'electric-piano',
  电钢琴: 'electric-piano',
  风琴: 'organ',
  管风琴: 'organ',
  竖琴: 'harp',
  古筝: 'guzheng',
  人声: 'voice',
  主唱: 'voice',
  旋律: 'voice',
  女高音: 'soprano',
  女中音: 'alto',
  女低音: 'alto',
  男高音: 'tenor',
  男中音: 'bass',
  男低音: 'bass',
  小提琴: 'violin',
  中提琴: 'viola',
  大提琴: 'cello',
  低音提琴: 'contrabass',
  倍大提琴: 'contrabass',
  二胡: 'erhu',
  长笛: 'flute',
  笛子: 'dizi',
  竹笛: 'dizi',
  双簧管: 'oboe',
  单簧管: 'clarinet',
  黑管: 'clarinet',
  大管: 'bassoon',
  巴松: 'bassoon',
  萨克斯: 'alto-sax',
  中音萨克斯: 'alto-sax',
  次中音萨克斯: 'tenor-sax',
  小号: 'trumpet',
  圆号: 'horn',
  长号: 'trombone',
  大号: 'tuba',
  吉他: 'guitar',
  木吉他: 'guitar',
  电吉他: 'electric-guitar',
  贝斯: 'bass-guitar',
  电贝斯: 'bass-guitar',
  琵琶: 'pipa',
  vocals: 'voice',
  vocal: 'voice',
  cello: 'cello',
  violoncello: 'cello',
  'double-bass': 'contrabass',
  'french-horn': 'horn',
  sax: 'alto-sax',
  saxophone: 'alto-sax',
  'acoustic-guitar': 'guitar',
  bassguitar: 'bass-guitar',
  'electric-bass': 'bass-guitar'
}

/** 乐器名 → id（认 id、中文名、英文名；认不出返回 null） */
export function resolveInstrument(text) {
  const raw = String(text ?? '').trim()
  if (!raw) return null
  const key = raw.toLowerCase().replace(/\s+/g, '-')
  if (INSTRUMENTS[key]) return key
  if (ALIASES[raw]) return ALIASES[raw]
  if (ALIASES[key]) return ALIASES[key]
  for (const [id, info] of Object.entries(INSTRUMENTS)) {
    if (info.label === raw || info.name.toLowerCase() === raw.toLowerCase()) return id
  }
  return null
}

export function instrumentInfo(id) {
  return INSTRUMENTS[id] ?? INSTRUMENTS.piano
}

/** 给 AI 看的乐器清单（一行） */
export function instrumentList() {
  return INSTRUMENT_IDS.map((id) => `${id} ${INSTRUMENTS[id].label}`).join('、')
}
