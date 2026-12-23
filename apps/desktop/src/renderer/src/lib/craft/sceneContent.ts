/** Data-bearing templates can still be previewed with examples. Only verified content
 * counts as a completed editorial placement. No rows or prompts are copied into receipts. */
type Data = Record<string, unknown>
type List = unknown[]
const records = (v: unknown): v is Data => !!v && typeof v === 'object' && !Array.isArray(v)
const numeric = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
const someText = (v: unknown) => typeof v === 'string' && !!v.trim()
const list = (v: unknown, min = 1): v is List => Array.isArray(v) && v.length >= min
function values(input: unknown, labels: unknown) {
  return list(input, 2) && list(labels, 2) && input.length === labels.length && input.every(numeric)
}
function point(v: unknown) {
  return records(v) && someText(v.name) && numeric(v.lon) && Math.abs(v.lon) <= 180 && numeric(v.lat) && Math.abs(v.lat) <= 90
}

const required: Record<string, string[]> = {
  'diagram-timeline': ['title','events'],
  'map-route': ['title','stops'],
  'globe-flight': ['title','from','to'],
  'map-world-countries': ['title','countries','unit','subtitle'],
  'chart-bar-race': ['title','years','series','unit'],
  'fin-combo-dual': ['title','labels','bars','line','barName','lineName','source'],
  'fin-multi-line': ['title','xLabels','series','source'],
  'fin-count-up': ['label','value','unit','period','delta','deltaLabel','history','historyLabels','source'],
  'collage-vox-investigation': ['title','clues','doc','stat','bars','verdict'],
  'collage-vox-story': ['head','rows','source'],
  'collage-vox-motion': ['head','rows','source'],
  'look-bauhaus': ['title','subtitle'],
  'look-paperclip': ['title','parts','origins','dest','destLat','destLon'],
  'look-hud': ['target','storm','telemetry','lockInfo'],
  'look-liquid': ['word','tagline'],
  'look-aurora-glass': ['brand','tagline','plan'],
  'look-hanazi': ['brand','title'],
  'look-isometric': ['title','cards'],
  'look-morph': ['title','steps'],
  'look-collage': ['title','banner'],
  'look-line-art': ['title','subtitle'],
  'look-flat-vector': ['title','steps'],
  'look-cel-boil': ['title','subtitle'],
  'look-pixel': ['title','line'],
  'look-synthwave': ['title','subtitle']
}
export const contentFields = (name: string) => Object.hasOwn(required, name) ? required[name] : undefined

const geo = (v: unknown) => list(v, 2) && numeric(v[0]) && Math.abs(v[0]) <= 180 && numeric(v[1]) && Math.abs(v[1]) <= 90
const pair = (v: unknown) => list(v, 2) && someText(v[0]) && numeric(v[1])

// Unchanged examples are not always wrong (units and labels can coincide).
// Surface them in the call result without copying the values into the timeline.
export function reusedExamples(name: string, defaults: Data, params: Data) {
  if (!contentFields(name)) return []
  return Object.keys(defaults).filter(key => {
    if (defaults[key] == null || JSON.stringify(params[key]) !== JSON.stringify(defaults[key])) return false
    if (contentFields(name)?.includes(key)) return true
    return /^(?:kicker|subtitle|issue|note|deck|stamp|badge|brand|code|system|systemSub|destEn|total|en|desc|delivered|delta|deltaLabel|heard|reply|chapter|focus|ep|sign|npc|bars|stat|tag|source|verdict)$/.test(key)
  })
}

/** Warn about examples or inconsistent inputs while keeping the native preview available. */
export function checkSceneContent(name: string, defaults: Data, params: Data) {
  const fields = contentFields(name)
  if (!fields) return []
  const notes: string[] = []
  const changed = (key: string) => JSON.stringify(params[key]) !== JSON.stringify(defaults[key])
  const empty = fields.filter(k => {
    const v = params[k]
    return v == null || typeof v === 'string' && !v.trim() || Array.isArray(v) && !v.length
  })
  if (empty.length) notes.push('缺少本期内容 ' + empty.join('、'))
  // Generic labels, units, and a point in time can legitimately coincide with an example.
  // Compare the actual subject/data rather than requiring every parameter to change.
  const groups: Record<string, string[]> = {
    'globe-flight': ['from','to'], 'map-route': ['stops'], 'map-world-countries': ['countries'],
    'diagram-timeline': ['events'], 'chart-bar-race': ['series'],
    'look-morph': ['steps'], 'look-isometric': ['cards'], 'look-hud': ['storm','telemetry'],
    'look-flat-vector': ['steps'], 'look-paperclip': ['parts','origins'], 'look-aurora-glass': ['plan'],
    'fin-combo-dual': ['bars','line'], 'fin-multi-line': ['series'], 'fin-count-up': ['value','history'],
    'collage-vox-investigation': ['clues','doc'], 'collage-vox-motion': ['rows'], 'collage-vox-story': ['rows']
  }
  const payload = groups[name] ?? fields
  if (!payload.some(changed)) notes.push('画面仍在使用模板示例，请填写本期数据 ' + payload.join('、'))
  if (name.startsWith('fin-') && (!changed('source') || /示意|示例|样例|DEMO/i.test(String(params.source)))) {
    notes.push('核对数据口径并填写来源，不沿用示意出处')
  }
  if (name === 'diagram-timeline') {
    const events = params.events
    if (!list(events, 2) || events.some((v,i) => {
      const prev = events[i-1]
      return !records(v) || !someText(v.label) || !numeric(v.year) ||
        records(prev) && numeric(prev.year) && prev.year > v.year
    })) notes.push('events 按时间顺序传入至少两项，每项写 year 和 label')
  }
  if (name === 'map-route' && (!list(params.stops, 2) || !params.stops.every(point)) ||
    name === 'globe-flight' && !(point(params.from) && point(params.to))) {
    notes.push('核对路线起止点，每个地点应有 name、lon 和 lat')
  }
  if (name === 'map-world-countries' && (!list(params.countries) ||
    !params.countries.every(v => records(v) && someText(v.name) && numeric(v.value)))) notes.push('核对地区名称与数值')
  if (name === 'chart-bar-race' && (!list(params.years, 2) || params.years.some((v,i,a) =>
    !(numeric(v) || someText(v)) || i > 0 && numeric(v) && numeric(a[i-1]) && v <= Number(a[i-1])) ||
    new Set(params.years.map(y => String(y).trim())).size !== params.years.length)) {
    notes.push('年份应按时间顺序填写，检查是否空白、重复或倒序')
  }
  if (name === 'chart-bar-race' && (!records(params.series) || !Object.keys(params.series).length ||
    !Object.values(params.series).every(row => values(row,params.years)))) notes.push('每条序列的数值个数应和年份一致')
  if (name === 'fin-multi-line' && (!list(params.series) || !params.series.every(s =>
    records(s) && someText(s.name) && values(s.values,params.xLabels)))) notes.push('每条折线应有名称，数据与横轴标签一一对应')
  if (name === 'fin-combo-dual' && (!values(params.line,params.labels) || !values(params.bars,params.labels))) {
    notes.push('柱形与折线的数值需要和标签一一对应')
  }
  if (name === 'fin-count-up' && (!numeric(params.value) || !values(params.history,params.historyLabels))) {
    notes.push('请核对主数字、历史序列和各期标签')
  }
  if (name === 'collage-vox-investigation') {
    if (!list(params.clues,2) || params.clues.length > 6 || !params.clues.every(someText) ||
        !list(params.doc) || !params.doc.every(v => list(v,2) && someText(v[0]) && (someText(v[1]) || numeric(v[1])))) {
      notes.push('请提供 2 到 6 个线索，以及由字段和真实内容组成的 doc 数组')
    }
    if (!records(params.stat) || !numeric(params.stat.to) || !someText(params.stat.label) ||
        !list(params.bars) || !params.bars.every(v => records(v) && someText(v.label) && numeric(v.pct) && v.pct >= 0 && v.pct <= 100) ||
        !changed('stat') || !changed('bars')) notes.push('请替换调查模板中的示意大数字和比例图，核对 stat 与 bars 的数据口径')
  }
  if ((name === 'collage-vox-motion' || name === 'collage-vox-story') &&
    (!list(params.rows, 2) || !params.rows.every(pair))) notes.push('对比至少需要两组数据，每行填写名称和数值')
  if (name === 'look-hud' && (!records(params.storm) || !geo(params.storm.eye) ||
    !list(params.storm.track, 2) || !params.storm.track.every(geo) ||
    !list(params.telemetry, 4) || params.telemetry.length !== 4 || !params.telemetry.every(numeric))) {
    notes.push('请检查目标位置、轨迹坐标与四个仪表数值')
  }
  if (name === 'look-paperclip' && (!list(params.origins) || !params.origins.every(point) ||
      !geo([params.destLon,params.destLat]) || !list(params.parts,3) || params.parts.length !== 3 ||
      !params.parts.every(v => records(v) && someText(v.name) && someText(v.en) && someText(v.tag)))) {
    notes.push('核对三个拆解项的 name、en、tag 和起止地点的实际经纬度')
  }
  if (name === 'look-isometric' && (!list(params.cards,3) || params.cards.length !== 3 ||
    !params.cards.every(v => records(v) && someText(v.label) && numeric(v.value)))) {
    notes.push('三张信息牌应各有标签和数值')
  }
  if (name === 'look-flat-vector' && (!list(params.steps,4) || params.steps.length !== 4 || !params.steps.every(someText))) {
    notes.push('四个面板各需一个真实步骤')
  }
  if (name === 'look-morph' && (!list(params.steps,5) || params.steps.length !== 5 || !params.steps.every(
    v => records(v) && (someText(v.n) || numeric(v.n)) && someText(v.zh) && someText(v.en)))) {
    notes.push('变形镜头需要五个步骤，各含 n、zh、en')
  }
  if (name === 'look-aurora-glass' && (!list(params.plan,3) || params.plan.length !== 3 ||
    !params.plan.every(v => records(v) && someText(v.time) && someText(v.name) && someText(v.note)))) {
    notes.push('需要三个明确的日程，各含 time、name、note')
  }
  if (name === 'look-bauhaus' && [...String(params.title)].length > 3) notes.push('包豪斯主标题限三个字，请将其余文字放入副标题')
  return notes
}
