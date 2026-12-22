'use strict'

const el = id => document.getElementById(id)
const node = (tag, cls, text) => {
  const element = document.createElement(tag)
  if (cls) element.className = cls
  if (text != null) element.textContent = text
  return element
}
const pretty = n => n.toLocaleString('zh-CN')
const text = v => typeof v === 'string' ? (v || '""') : JSON.stringify(v)
const fold = v => String(v).normalize('NFKC').toLowerCase()
const data = window.ClipMasterCatalog

if (!data) {
  el('count').textContent = '载入未完成。请检查网络并刷新，或使用下方的文字指南。'
} else {
  directory(data)
}

function directory({ version, counts, rows, pool }) {
  const phrase = el('phrase'), kind = el('kind'), group = el('group')
  const url = new URL(location.href)
  const pageSize = 20
  let matches = [], page = 1, pageCount = 1, timer, opened = ''
  const sections = new Map()
  const params = pool.map(p => fold([p.key, p.label, p.section].join(' ')))
  const rowSearch = rows.map(([category, family, name, id, info]) => {
    if (!sections.has(category)) sections.set(category, new Set())
    sections.get(category).add(family)
    return [fold(id), fold(name), fold([category, family, info].join(' '))]
  })

  el('ver').textContent = 'v' + version + '　/　共 ' + pretty(rows.length) + ' 条注册记录'
  for (const [name, number] of Object.entries(counts)) {
    kind.add(new Option(name + '　' + pretty(number), name))
  }
  const compact = window.matchMedia('(max-width: 600px)')
  function fitLabels() {
    for (const option of kind.options) {
      if (option.value) option.text = option.value + (compact.matches ? '' : '　' + pretty(counts[option.value]))
    }
  }
  compact.addEventListener('change', fitLabels)
  fitLabels()
  function groups(value = '') {
    const items = sections.get(kind.value) || new Set()
    group.replaceChildren(new Option(kind.value ? '全部分类' : '请先选类型', ''))
    for (const name of items) group.add(new Option(name, name))
    group.disabled = !kind.value
    group.value = items.has(value) ? value : ''
  }
  function select(query, category, family) {
    phrase.value = String(query || '').slice(0, 160)
    kind.value = sections.has(category) ? category : ''
    groups(family)
  }
  function search(at = 1) {
    clearTimeout(timer)
    const words = fold(phrase.value).trim().split(/\s+/).filter(Boolean)
    const filter = kind.value, subset = group.value
    const buckets = [[], [], [], [], []]
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i]
      if ((filter && r[0] !== filter) || (subset && r[1] !== subset)) continue
      const [id, name, info] = rowSearch[i]
      let rank = 0
      for (const word of words) {
        if (id === word || name === word) continue
        if (name.startsWith(word) || id.startsWith(word)) rank = Math.max(rank, 1)
        else if (name.includes(word) || id.includes(word)) rank = Math.max(rank, 2)
        else if (info.includes(word)) rank = Math.max(rank, 3)
        else if (r[5].some(n => params[n].includes(word))) rank = 4
        else { rank = -1; break }
      }
      if (rank >= 0) buckets[rank].push(i)
    }
    matches = buckets.flat()
    pageCount = Math.max(1, Math.ceil(matches.length / pageSize))
    show(at, false)
  }
  function syncURL() {
    if (url.protocol === 'file:') return
    url.search = ''
    const values = { kind: kind.value, group: group.value, q: phrase.value.trim(), p: page > 1 ? page : '', item: opened }
    for (const [k, v] of Object.entries(values)) if (v) url.searchParams.set(k, v)
    history.replaceState(null, '', url)
  }
  function show(at, scroll = true) {
    page = Math.min(Math.max(1, Math.floor(Number(at)) || 1), pageCount)
    const start = (page - 1) * pageSize
    el('count').textContent = matches.length ? '找到 ' + pretty(matches.length) + ' 条，显示 ' +
      pretty(start + 1) + ' – ' + pretty(Math.min(start + pageSize, matches.length)) : '没有匹配的记录'
    const content = document.createDocumentFragment()
    if (!matches.length) {
      const empty = node('div', 'empty', '换一个关键词，或试试放宽类型和分类。')
      const reset = node('button', '', '清除筛选')
      reset.addEventListener('click', () => { el('finder').reset(); phrase.focus() })
      empty.append(reset)
      content.append(empty)
    }
    for (const index of matches.slice(start, start + pageSize)) {
      content.append(entry(rows[index], index))
    }
    el('results').replaceChildren(content)
    el('pager').hidden = pageCount === 1
    el('prev').disabled = el('first').disabled = page <= 1
    el('next').disabled = el('last').disabled = page >= pageCount
    el('pages').textContent = pageCount
    el('page').max = pageCount
    el('page').value = page
    if (scroll) el('found').scrollIntoView({ block: 'start' })
    syncURL()
  }
  function entry([category, family, name, id, description, refs, doc], index) {
    const card = node('details', 'item')
    const title = node('summary')
    const where = node('span', 'where')
    where.append(node('b', '', category), node('span', '', family))
    const middle = node('span', 'middle')
    middle.append(node('strong', '', name), node('code', '', id))
    const more = node('span', 'showMore', refs.length ? refs.length + ' 项参数' : '查看说明')
    title.append(where, middle, more)
    card.append(title)
    const key = String(index + 1)
    let filled = false
    function fill() {
      if (filled) return
      filled = true
      const detail = node('div', 'detail')
      const desc = node('p')
      const parts = (description || '请查看关联文档。').split('**')
      parts.forEach((part, n) => desc.append(n % 2 ? node('b', '', part) : document.createTextNode(part)))
      detail.append(desc)
      const guide = node('a', '', '阅读关联指南 ↗')
      guide.href = 'https://github.com/JJGS9527/clip-master-9527-open/blob/main/docs/' + doc
      detail.append(guide)
      if (refs.length) {
        const table = node('div', 'parameters')
        for (const ref of refs) table.append(parameter(pool[ref]))
        detail.append(table)
      }
      card.append(detail)
    }
    if (opened === key) { fill(); card.open = true }
    card.addEventListener('toggle', () => {
      if (!card.isConnected) return
      if (card.open) { fill(); opened = key }
      else if (opened === key) opened = ''
      syncURL()
    })
    return card
  }
  function describe(rule) {
    const list = v => (Array.isArray(v) ? v : [v]).map(text).join(' / ')
    if ('is' in rule) return rule.key + ' 等于 ' + list(rule.is)
    if ('not' in rule) return rule.key + ' 不等于 ' + list(rule.not)
    if ('has' in rule) return rule.key + ' 含 ' + list(rule.has)
    return text(rule)
  }
  function parameter(p) {
    const row = node('div', 'param')
    const key = node('div', 'pname')
    key.append(node('b', '', p.label || p.key), node('code', '', p.key))
    const val = node('div', 'pval')
    const tags = [p.type, p.section || p.group]
    if (p.hidden) tags.push('隐藏')
    if ('required' in p) tags.push(p.required ? '必填' : '可选')
    if (p.material) tags.push('素材')
    if (p.omitDefault) tags.push('默认值可省略')
    const line = node('div', 'facts')
    for (const tag of tags.filter(Boolean)) line.append(node('span', '', tag))
    val.append(line)
    const info = []
    if ('default' in p) info.push('默认 ' + text(p.default))
    if ('min' in p || 'max' in p) info.push('范围 ' + (p.min ?? '…') + ' – ' + (p.max ?? '…'))
    if ('step' in p) info.push('步长 ' + p.step)
    if ('hardMin' in p) info.push('下限 ' + p.hardMin)
    if ('hardMax' in p) info.push('上限 ' + p.hardMax)
    if (p.unit) info.push('单位 ' + p.unit)
    if (info.length) val.append(node('div', '', info.join('　')))
    if (p.options?.length) {
      const values = p.options.map(o => o.label && o.label !== String(o.value) ? o.label + ' (' + text(o.value) + ')' : text(o.value))
      val.append(node('div', 'optionList', '选项　' + values.join('、')))
    }
    if (p.when?.length) val.append(node('div', 'condition', '同时满足　' + p.when.map(describe).join(' 且 ')))
    if (p.whenAny?.length) val.append(node('div', 'condition', '满足其一　' + p.whenAny.map(describe).join(' 或 ')))
    row.append(key, val)
    return row
  }
  const apply = () => { opened = ''; search() }
  el('finder').addEventListener('submit', event => { event.preventDefault(); apply() })
  el('finder').addEventListener('reset', event => {
    event.preventDefault()
    select('', '', '')
    apply()
  })
  phrase.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(apply, 115) })
  kind.addEventListener('change', () => { groups(); apply() })
  group.addEventListener('change', apply)
  for (const button of document.querySelectorAll('.try button')) {
    button.addEventListener('click', () => {
      select(button.dataset.q, button.dataset.kind, button.dataset.group)
      apply()
    })
  }
  const go = n => { opened = ''; show(n) }
  el('prev').onclick = () => go(page - 1)
  el('next').onclick = () => go(page + 1)
  el('first').onclick = () => go(1)
  el('last').onclick = () => go(pageCount)
  el('page').addEventListener('change', () => go(el('page').value))
  el('page').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(el('page').value) } })
  const query = url.searchParams
  select(query.get('q'), query.get('kind'), query.get('group'))
  opened = query.get('item') || ''
  search(query.get('p'))
  if (opened) document.querySelector('.item[open]')?.scrollIntoView({ block: 'start' })
}
