/**
 * MG 配乐的风格表：MG 场景里 MG.music({ style }) 和对话工具 add_music_bed 共用。
 *
 * 编曲用钢琴卷帘的引擎（renderer/src/lib/mgMusic.ts 按这张表把风格展开成一首曲子，再用内置自研 GM 音色渲染），
 * 所以这里只放**纯数据**：主进程要把 id / 别名 / 速度交给 MG 渲染进程（场景里的 MG.beat / MG.bar 按它算拍子），
 * 渲染进程拿全部字段去编曲。两边读的是同一份，拍子和编出来的曲子永远对得上。
 *
 * 乐器写 GM 编号（0 起算）：内置音色库 128 个 GM 音色都有，不用下载任何东西。
 */

/** 织体（和 lib/music/song.ts 的 CHORD_STYLES 一致） */
export type MgPartStyle =
  | 'block'
  | 'pad'
  | 'strum'
  | 'pulse-4'
  | 'pulse-8'
  | 'offbeat'
  | 'arp-up'
  | 'arp-down'
  | 'arp-updown'
  | 'alberti'
  | 'broken'
  | 'bass-root'
  | 'bass-pulse'
  | 'bass-root-fifth'
  | 'bass-octave'
  | 'bass-walk'

/** 声部的用途：MG.music({ instruments: { chords: "电钢琴" } }) 按这个名字换乐器 */
export type MgPartRole = 'chords' | 'bass' | 'pad' | 'arp'

export type MgMusicPart = {
  role: MgPartRole
  name: string
  /** GM 音色号（0 起算） */
  program: number
  style: MgPartStyle
  octave?: number
  vel?: number
  /** 轨道音量（线性，默认 0.8） */
  volume?: number
  reverb?: number
  pan?: number
  /** 琶音 / 脉冲步长（拍） */
  step?: number
}

export type MgMusicStyle = {
  id: string
  label: string
  /** 中英文别名（「科技感」「未来」「tech」都认成 tech） */
  aliases: string[]
  /** 一句话：适合什么画面 */
  mood: string
  bpm: number
  key: string
  /** 和弦进行，一个和弦一小节，循环铺满 */
  chords: string
  parts: MgMusicPart[]
  /** 步进鼓谱（每小节 16 格）：full = 正常；light = 开头一小节和 intensity 低时用。null = 不要鼓 */
  drums: { full: Record<string, string>; light: Record<string, string> } | null
  swing?: number
  ending: 'hit' | 'fade' | 'ring'
}

export const MG_MUSIC_STYLES: MgMusicStyle[] = [
  {
    id: 'tech',
    label: '科技',
    aliases: ['科技', '未来', '科幻', '赛博', '电子', '数码', 'tech', 'future', 'sci-fi', 'scifi', 'cyber', 'electronic', 'edm', 'digital'],
    mood: '科技产品、数据可视化、未来感、互联网',
    bpm: 120,
    key: 'A minor',
    chords: 'Am F C G',
    parts: [
      { role: 'bass', name: '合成贝斯', program: 38, style: 'bass-octave', vel: 92, volume: 0.8 },
      { role: 'pad', name: '合成铺底', program: 89, style: 'pad', vel: 58, volume: 0.45, reverb: 0.45 },
      { role: 'arp', name: '锯齿琶音', program: 81, style: 'arp-up', step: 0.25, octave: 5, vel: 64, volume: 0.32, reverb: 0.35 }
    ],
    drums: {
      full: { kick: 'x...x...x...x...', clap: '....x.......x...', ohh: '..x...x...x...x.', hat: 'x.o.x.o.x.o.x.o.' },
      light: { kick: 'x.......x.......', hat: '..x...x...x...x.' }
    },
    ending: 'hit'
  },
  {
    id: 'pop',
    label: '流行轻快',
    aliases: ['流行', '轻快', '明快', '活力', '阳光', 'pop', 'upbeat', 'bright', 'happy'],
    mood: '生活方式、产品种草、Vlog、轻松讲解',
    bpm: 104,
    key: 'C major',
    chords: 'C G Am F',
    parts: [
      { role: 'chords', name: '钢琴', program: 0, style: 'broken', vel: 76, volume: 0.75 },
      { role: 'bass', name: '贝斯', program: 33, style: 'bass-root-fifth', vel: 88, volume: 0.8 },
      { role: 'pad', name: '铺底', program: 89, style: 'pad', vel: 54, volume: 0.4, reverb: 0.4 }
    ],
    drums: {
      full: { kick: 'x.......x.x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' },
      light: { kick: 'x.......x.......', hat: 'x...x...x...x...' }
    },
    ending: 'hit'
  },
  {
    id: 'warm',
    label: '温暖治愈',
    aliases: ['温暖', '治愈', '温馨', '感人', '抒情', '柔和', '亲情', 'warm', 'healing', 'gentle', 'emotional', 'heartwarming'],
    mood: '人物故事、公益、情感、温柔的科普',
    bpm: 82,
    key: 'C major',
    chords: 'C Am F G',
    parts: [
      { role: 'chords', name: '钢琴', program: 0, style: 'arp-updown', step: 0.5, vel: 68, volume: 0.75, reverb: 0.35 },
      { role: 'pad', name: '弦乐', program: 48, style: 'pad', vel: 56, volume: 0.5, reverb: 0.45 },
      { role: 'bass', name: '低音提琴', program: 32, style: 'bass-root', vel: 76, volume: 0.7 }
    ],
    drums: {
      full: { kick: 'x.......x.......', shaker: 'x.o.x.o.x.o.x.o.' },
      light: { shaker: 'x.o.x.o.x.o.x.o.' }
    },
    ending: 'ring'
  },
  {
    id: 'lofi',
    label: 'Lo-fi 慵懒',
    aliases: ['lofi', 'lo-fi', '低保真', '慵懒', '学习', '放松', 'chill', 'lounge', 'relax'],
    mood: '学习、日常、慢节奏讲解、夜晚',
    bpm: 80,
    key: 'C major',
    chords: 'Dm9 G13 Cmaj9 A7',
    parts: [
      { role: 'chords', name: '电钢琴', program: 4, style: 'strum', vel: 66, volume: 0.7, reverb: 0.35 },
      { role: 'bass', name: '贝斯', program: 33, style: 'bass-root', vel: 80, volume: 0.75 }
    ],
    drums: {
      full: { kick: 'x......x..x.....', snare: '....x.......x..o', hat: 'x.x.x.x.x.x.x.x.' },
      light: { kick: 'x.........x.....', hat: 'x.x.x.x.x.x.x.x.' }
    },
    swing: 0.2,
    ending: 'fade'
  },
  {
    id: 'cinematic',
    label: '电影感',
    aliases: ['电影', '大气', '史诗', '震撼', '宏大', '激昂', '热血', '片头', 'cinematic', 'epic', 'trailer', 'orchestral', 'heroic'],
    mood: '片头、宏大叙事、历史、成就与高潮',
    bpm: 76,
    key: 'A minor',
    chords: 'Am F C G',
    parts: [
      { role: 'chords', name: '弦乐', program: 48, style: 'pulse-8', vel: 74, volume: 0.7, reverb: 0.5 },
      { role: 'pad', name: '铜管', program: 61, style: 'pad', octave: 3, vel: 62, volume: 0.45, reverb: 0.5 },
      { role: 'bass', name: '定音鼓', program: 47, style: 'bass-root', octave: 2, vel: 84, volume: 0.6, reverb: 0.4 },
      { role: 'arp', name: '合唱', program: 52, style: 'pad', octave: 4, vel: 48, volume: 0.28, reverb: 0.6 }
    ],
    drums: {
      full: { kick: 'x.......x.......', floor: 'x.......x..x....' },
      light: { floor: 'x...............' }
    },
    ending: 'hit'
  },
  {
    id: 'corporate',
    label: '商务宣传',
    aliases: ['商务', '企业', '宣传', '品牌', '汇报', '职场', '励志', 'corporate', 'business', 'brand', 'presentation', 'inspiring'],
    mood: '企业宣传、品牌介绍、汇报、励志',
    bpm: 112,
    key: 'C major',
    chords: 'F C G Am',
    parts: [
      { role: 'chords', name: '钢琴', program: 0, style: 'pulse-8', vel: 66, volume: 0.6 },
      { role: 'arp', name: '清音吉他', program: 27, style: 'offbeat', vel: 60, volume: 0.42, pan: 0.25 },
      { role: 'bass', name: '贝斯', program: 33, style: 'bass-root', vel: 84, volume: 0.8 },
      { role: 'pad', name: '铺底', program: 89, style: 'pad', vel: 50, volume: 0.35, reverb: 0.4 }
    ],
    drums: {
      full: { kick: 'x.......x.......', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' },
      light: { kick: 'x.......x.......', hat: 'x.x.x.x.x.x.x.x.' }
    },
    ending: 'hit'
  },
  {
    id: 'playful',
    label: '俏皮卡通',
    aliases: ['俏皮', '卡通', '可爱', '搞笑', '欢快', '童趣', '萌', 'playful', 'cartoon', 'cute', 'funny', 'kids', 'quirky'],
    mood: '卡通、搞笑、萌宠、儿童、轻松的小知识',
    bpm: 124,
    key: 'C major',
    chords: 'C F G C',
    parts: [
      { role: 'chords', name: '马林巴', program: 12, style: 'alberti', vel: 84, volume: 0.7 },
      { role: 'arp', name: '拨弦', program: 45, style: 'pulse-4', vel: 70, volume: 0.45 },
      { role: 'bass', name: '大号', program: 58, style: 'bass-root-fifth', vel: 86, volume: 0.7 }
    ],
    drums: {
      full: { kick: 'x.......x.......', snare: '....x.......x...', woodblock: '..x...x...x...x.' },
      light: { woodblock: 'x...x...x...x...' }
    },
    ending: 'hit'
  },
  {
    id: '8bit',
    label: '8-bit 游戏',
    aliases: ['8bit', '8-bit', '像素', '游戏', '芯片', '复古游戏', 'chiptune', 'game', 'retro', 'pixel', 'arcade'],
    mood: '游戏、像素风、复古、闯关与升级',
    bpm: 140,
    key: 'C major',
    chords: 'C Am F G',
    parts: [
      { role: 'arp', name: '方波琶音', program: 80, style: 'arp-up', step: 0.25, octave: 5, vel: 72, volume: 0.38 },
      { role: 'bass', name: '合成贝斯', program: 38, style: 'bass-octave', vel: 88, volume: 0.7 }
    ],
    drums: {
      full: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' },
      light: { kick: 'x.......x.......' }
    },
    ending: 'hit'
  },
  {
    id: 'chinese',
    label: '中国风',
    aliases: ['中国风', '古风', '国风', '东方', '传统', '民乐', '国潮', 'chinese', 'oriental', 'asian'],
    mood: '传统文化、历史、诗词、国潮',
    bpm: 76,
    key: 'D 五声',
    chords: 'D G Bm A',
    parts: [
      { role: 'chords', name: '古筝', program: 107, style: 'broken', vel: 76, volume: 0.72, reverb: 0.4 },
      { role: 'arp', name: '长笛', program: 73, style: 'pad', octave: 5, vel: 54, volume: 0.32, reverb: 0.5 },
      { role: 'pad', name: '弦乐', program: 48, style: 'pad', vel: 50, volume: 0.4, reverb: 0.45 },
      { role: 'bass', name: '低音提琴', program: 32, style: 'bass-root', vel: 70, volume: 0.5 }
    ],
    drums: {
      full: { floor: 'x.......x.......', woodblock: '..x...x...x...x.' },
      light: { woodblock: 'x.......x.......' }
    },
    ending: 'ring'
  },
  {
    id: 'ambient',
    label: '空灵氛围',
    aliases: ['氛围', '空灵', '安静', '冥想', '梦幻', '宇宙', '太空', '星空', 'ambient', 'dreamy', 'space', 'calm', 'atmosphere'],
    mood: '宇宙天文、自然、冥想、梦境、慢镜头',
    bpm: 70,
    key: 'C major',
    chords: 'Cmaj7 Am7 Fmaj7 G',
    parts: [
      { role: 'pad', name: '暖铺底', program: 89, style: 'pad', vel: 58, volume: 0.6, reverb: 0.6 },
      { role: 'arp', name: '钢片琴', program: 8, style: 'arp-up', step: 1, octave: 5, vel: 46, volume: 0.3, reverb: 0.6 }
    ],
    drums: null,
    ending: 'ring'
  },
  {
    id: 'suspense',
    label: '悬疑紧张',
    aliases: ['悬疑', '紧张', '神秘', '揭秘', '犯罪', '危机', '惊悚', '黑暗', 'suspense', 'mystery', 'tension', 'dark', 'thriller'],
    mood: '揭秘、悬念、危机、真相、风险提示',
    bpm: 96,
    key: 'A minor',
    chords: 'Am Am F E',
    parts: [
      { role: 'pad', name: '低音弦乐', program: 48, style: 'pad', octave: 3, vel: 62, volume: 0.6, reverb: 0.5 },
      { role: 'bass', name: '合成贝斯', program: 38, style: 'bass-pulse', vel: 78, volume: 0.6 },
      { role: 'arp', name: '拨弦', program: 45, style: 'pulse-8', octave: 4, vel: 52, volume: 0.3 }
    ],
    drums: {
      full: { kick: 'x.......x.......', hat: 'x.x.x.x.x.x.x.x.' },
      light: { hat: 'x.x.x.x.x.x.x.x.' }
    },
    ending: 'ring'
  },
  {
    id: 'jazz',
    label: '爵士优雅',
    aliases: ['爵士', '优雅', '咖啡', '小资', 'jazz', 'swing', 'elegant', 'cafe'],
    mood: '美食、生活品味、优雅的讲解',
    bpm: 112,
    key: 'C major',
    chords: 'Dm7 G7 Cmaj7 A7',
    parts: [
      { role: 'chords', name: '钢琴', program: 0, style: 'strum', vel: 68, volume: 0.65, reverb: 0.3 },
      { role: 'bass', name: '低音提琴', program: 32, style: 'bass-walk', vel: 82, volume: 0.75 }
    ],
    drums: {
      full: { ride: 'x.x.x.x.x.x.x.x.', pedal: '....x.......x...', kick: 'x.........x.....' },
      light: { ride: 'x.x.x.x.x.x.x.x.' }
    },
    swing: 0.3,
    ending: 'ring'
  },
  {
    id: 'news',
    label: '资讯播报',
    aliases: ['新闻', '资讯', '财经', '播报', '快讯', '行情', 'news', 'broadcast', 'finance', 'report'],
    mood: '新闻快讯、财经行情、数据播报',
    bpm: 118,
    key: 'A minor',
    chords: 'Am F G Am',
    parts: [
      { role: 'chords', name: '合成弦乐', program: 50, style: 'pulse-8', vel: 68, volume: 0.5 },
      { role: 'bass', name: '合成贝斯', program: 38, style: 'bass-root', vel: 84, volume: 0.75 },
      { role: 'pad', name: '铺底', program: 89, style: 'pad', vel: 48, volume: 0.32, reverb: 0.4 }
    ],
    drums: {
      full: { kick: 'x...x...x...x...', clap: '....x.......x...', hat: '..x...x...x...x.' },
      light: { kick: 'x...x...x...x...' }
    },
    ending: 'hit'
  }
]

const norm = (text: string): string => text.trim().toLowerCase().replace(/\s+/g, '')

/**
 * 按文字找风格：id / 别名完全一致 → 文字里包含某个别名（「科技感」→ 科技）→ 别名里包含这段文字。找不到返回 null。
 *
 * MG 运行时（resources/mg/runtime.js 的 musicStyleOf）用同一套规则挑速度，两边必须一致。
 */
export function matchMusicStyle(text: string | undefined): MgMusicStyle | null {
  const q = norm(String(text ?? ''))
  if (!q) return null
  const exact = MG_MUSIC_STYLES.find((s) => s.id === q || s.aliases.some((a) => norm(a) === q))
  if (exact) return exact
  const contains = MG_MUSIC_STYLES.find((s) => s.aliases.some((a) => q.includes(norm(a))))
  if (contains) return contains
  return MG_MUSIC_STYLES.find((s) => s.aliases.some((a) => norm(a).includes(q))) ?? null
}

/** 交给 MG 渲染进程的精简版（场景里 MG.beat / MG.bar 按它算拍子） */
export function musicStyleTempos(): Array<{ id: string; aliases: string[]; bpm: number }> {
  return MG_MUSIC_STYLES.map((s) => ({ id: s.id, aliases: s.aliases, bpm: s.bpm }))
}
