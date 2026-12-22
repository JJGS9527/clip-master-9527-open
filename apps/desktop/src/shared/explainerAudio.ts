/** 讲解选声。只做时序和语义判断，不读写工程。秒数均为成片时间。 */
export const SOUND_TOOL = 'plan_explainer_audio'
export type Source = 'mixed' | 'dry' | 'script'
export type Tone = 'natural' | 'serious' | 'playful'
export type Mark = 'auto' | 'hook' | 'example' | 'number' | 'list' | 'turn' | 'reveal' | 'chapter' | 'summary' | 'quiet'
export type Phrase = { start: number; end: number; text: string; mark?: Mark; hit?: number }
export type AudioRow = {
  key: string; type: 'music' | 'sfx' | 'quiet'; start: number; end: number; role: string; reason: string; volume: number
}
export const MARKS: Mark[] = ['auto', 'hook', 'example', 'number', 'list', 'turn', 'reveal', 'chapter', 'summary', 'quiet']
export const SOUND_TOOL_DEF = {
  name: SOUND_TOOL,
  description: '视频配音、配乐、音效选择。先用 listen_audio 回听再指定 source。plan 读时间线字幕、SRT 或实测句界，按语气、重音与停顿推荐音色和当前渠道音乐、音效。apply 仅给明确的 dry 干声添加选中的配乐和音效，不合成人声、不改原声。mixed 保护已有混音。脚本阶段用 script，正式配音用 generate_voiceover。可用标记覆盖自动分类。',
  parameters: {
    type: 'object',
    properties: {
      mode: { type: 'string', enum: ['plan', 'apply'] },
      source: { type: 'string', enum: ['mixed', 'dry', 'script'] },
      tone: { type: 'string', enum: ['natural', 'serious', 'playful'] },
      srt: { type: 'string', description: '字幕正文；不传时默认读取当前时间线字幕。' },
      script: { type: 'string', description: '只有文稿时建议音色和停顿，不能据此直接落声音。' },
      cues: { type: 'array', items: { type: 'object', required: ['start', 'end', 'text'], properties: {
        start: {type:'number'}, end:{type:'number'}, text:{type:'string'}, mark:{type:'string',enum:MARKS},
        hit:{type:'number',description:'句内重音对应的时间线绝对秒数'}
      } } },
      fromSec: { type: 'number' }, toSec: { type: 'number' },
      musicVolume: { type: 'number', description: '配乐线性增益，0 关闭' },
      sfxVolume: { type: 'number', description: '音效线性增益，0 关闭' },
      picks: { type: 'array', description: 'apply 时只放列表中的项目。key 和 id 必须出自同一个 plan。', items: {
        type: 'object', properties: { key: { type: 'string' }, id: { type: 'string' } }, required: ['key','id']
      } }
    },
    required: ['mode', 'source']
  }
}

export function narration(tone: Tone) {
  if (tone === 'serious') return { speed: .98, tags: /沉稳|稳重|纪实|旁白|历史|解说|磁性/, direction: '稳重、近讲。关键数字放慢，转折前收短，结尾自然下落。', pause: .42 }
  if (tone === 'playful') return { speed: 1.08, tags: /清亮|俏皮|明快|活力|活泼|灵动/, direction: '轻快、有笑意。反问轻抬，包袱后留半拍，别把整段念成广告。', pause: .58 }
  return { speed: 1.04, tags: /清亮|自然|讲解|知性|亲切|清晰|明亮/, direction: '像问身边的人。起句近讲，例子放松，金额和单位连读。转折放低，答案短而清楚。', pause: .48 }
}

const question = /[?？]|为什么|怎么|有没有|能不能|你猜|吗[，。！]?$/
const numbered = /[0-9０-９]|[一二两三四五六七八九十百千万亿]+(?:元|块|碗|成|倍|次|年|万|亿|个|种|条|家|分之)/
export function classify(c: Phrase, i: number, prev?: Phrase): Mark {
  if (c.mark && c.mark !== 'auto') return c.mark
  const t = c.text.trim()
  if (/^(但是|可是|等等|不过|话说回来|然而|但问题|反过来|问题来了|先别急|注意[，啊])/u.test(t)) return 'turn'
  if (/总结|總結|最后我们|回到最初|归根到底|说到底|最后一点|最后记住|简单回顾/.test(t)) return 'summary'
  if (/第[一二三四五六七八九十\d]+[章节种招条步]|接下来|下一[节部分]|再看一个/.test(t)) return 'chapter'
  if (/^(答案|只剩|只够|原来|这就是|就是[，：]|揭晓|结果是|这才是)/.test(t) ||
      (prev && question.test(prev.text) && c.start - prev.end > .36 && t.length < 14 && !question.test(t))) return 'reveal'
  if (/假设|举个|比如|例如|打个比方|想象一下|如果你/.test(t)) return 'example'
  if (question.test(t) || i === 0) return 'hook'
  if (t.includes('、')) return 'list'
  if (numbered.test(t)) return 'number'
  if (/[、]/.test(t) || (t.length < 5 && c.end - c.start < 1 && !/[了的呢啊吧是]/.test(t))) return 'list'
  return 'auto'
}

const sec = (t: number) => Math.round(t * 1000) / 1000
export function scoreSpeech(cues: Phrase[], source: Source, tone: Tone, musicVolume=.115, sfxVolume=.29) {
  const rows: AudioRow[] = []
  if (!cues.length) return rows
  const a = cues[0].start, end = Math.max(...cues.map(c => c.end))
  const push = (type: AudioRow['type'], start: number, stop: number, role: string, reason: string, volume: number) => {
    start = sec(Math.max(start, a)); stop = sec(Math.min(stop, end))
    if (stop <= start || (type === 'music' && stop-start < 2.8) || (type !== 'quiet' && !volume)) return
    rows.push({ key: type + '-' + start + '-' + role, type, start, end: stop, role, reason, volume: sec(volume) })
  }
  if (source === 'mixed') {
    push('quiet',a,end,'原混音','已有音乐、音效或尚未核听，保留原声，避免叠加。',0)
    return rows
  }
  const marks = cues.map((c,i)=>classify(c,i,cues[i-1]))
  let bed = a + Math.min(1.05, (cues[0].end-a)*.78)
  let style = tone === 'serious' ? 'news' : tone === 'playful' ? 'playful' : 'jazz'
  let why = '起句先听人声，再入轻节奏'
  let lastHit = -100, lastRole = '', taps = 0
  const close = (t: number) => {
    // 演讲长段每 50 秒左右留一个可编辑的接点，不跨过转折留白。
    if (t-bed>48*10000) throw Error('单个连续段需要生成一万多个配乐片段，请检查时间单位或分段分析')
    while (t - bed > 55) {
      push('music',bed,bed+48,style,why,musicVolume);bed+=48
    }
    push('music',bed,t,style,why,musicVolume)
  }
  const change = (at: number, next: string, reason: string) => {
    if (next === style || at - bed < 7 || end - at < 3) return
    close(at); bed=at; style=next; why=reason
  }
  push('quiet',a,bed,'开场','先把问题说清楚',0)
  for (let i=0;i<cues.length;i++) {
    const c=cues[i], mark=marks[i], t=c.start
    const gap=(cues[i+1]?.start??end)-c.end
    const hit = (role: string, pos: number, len: number, reason: string, level=1) => {
      pos = c.hit ?? pos
      const spacing = role==='tick' && lastRole==='tick' ? .34 : tone==='serious' ? 2.8 : tone==='playful' ? 1.25 : 1.85
      const distance = role === 'impact' && lastRole === 'ding' ? .84 : spacing
      if (pos-lastHit < distance || (lastRole === role && role !== 'tick' && pos-lastHit<5)) return
      push('sfx',pos,pos+len,role,reason,sfxVolume*level)
      lastHit=pos; lastRole=role
    }
    if (mark!=='list') taps=0
    if (mark==='quiet'||mark==='turn') {
      const from=Math.max(a,t-.16)
      close(from)
      const until=mark==='quiet'?c.end:Math.min(end,Math.max(t+.62,Math.min(c.end+.12,t+1.65)))
      push('quiet',from,until,'留白',mark==='quiet'?'指定只留原声':'转折字单独站住，后半句再进音乐',0)
      bed=Math.max(bed,until);style='suspense';why='转折后改用低密度脉冲'
    } else if (mark==='summary') {
      change(t,'warm','回顾用柔和收束，留出尾音')
    } else if (mark==='chapter') {
      change(t,'cinematic','换章再换动机')
      hit('whoosh',Math.max(a,t-.15),.52,'气流略早于新章节',.8)
    } else if (mark==='example') {
      change(t,'lofi','举例换轻节拍，给解释让位')
      hit('pop',t+.09,.31,'例子中的物件出现',.7)
    } else if (mark==='number') {
      const currency=c.text.search(/[0-9０-９一二两三四五六七八九十百千万亿点.]+(?:美元|美金|日元|元|块钱|块)/)
      const money=currency>=0
      const digits=money?currency:c.text.search(/[0-9０-９一二两三四五六七八九十百千万亿]/)
      hit(money?'coin':'click',t+(c.end-t)*Math.max(0,digits)/Math.max(1,c.text.length),.36,money?'金额出现，轻落一枚':'数量变化只点一下',.72)
    } else if (mark==='reveal') {
      hit('impact',t+.04,.59,'答案重音，保留前面的空拍',.84)
    } else if (mark==='list' && (marks[i+1]==='list'||marks[i-1]==='list'||c.mark==='list'||c.text.includes('、'))) {
      const count=Math.min(4,c.text.split('、').length)
      for (let j=0;j<count && taps<4;j++,taps++) hit('tick',t+.035+j*(c.end-t)/count,.21,'并列项短点，不连打长音',.56)
    } else if (mark==='hook' && (i || marks[i+1]==='reveal') && gap>.34 && marks[i+1]!=='turn') {
      hit('ding',c.end+.02,Math.min(.52,gap-.06),'问完再叮，避开下一句',.76)
    }
    if (mark==='hook' && gap>.7 && marks[i+1]==='reveal') {
      // 问句后的提示音衰减完，给答案留一拍，不把这段空白误判成漏配。
      close(c.end)
      push('quiet',c.end+.56,cues[i+1].start,'等答案','提示音之后给观众思考时间',0)
      bed=cues[i+1].start+.16
      why='答案落地后轻入'
    } else if (gap>2 && i+1<cues.length) {
      const cut=mark==='quiet' ? c.end : c.end+Math.min(1.6,gap*.54)
      close(cut); bed=cues[i+1].start+.28
      push('quiet',cut,bed,'停顿','乐句收尾后把下一句让给人声',0)
    }
  }
  close(end)
  // 多语字幕和重叠句界可能把前一段音乐延伸到留白中。优先保护留白，裁掉跨界的尾音。
  const quiet=rows.filter(x=>x.type==='quiet')
  for (const r of rows) if (r.type!=='quiet') {
    for (const q of quiet) if (r.start<q.end && r.end>q.start) {
      if (r.type==='music' && r.start>=q.start) r.start=q.end
      else r.end=Math.min(r.end,q.start)
    }
    r.key=r.type+'-'+r.start+'-'+r.role
  }
  return rows.filter(r=>r.end-r.start>(r.type==='music'?2.79:.08)).sort((l,r)=>l.start-r.start)
}
