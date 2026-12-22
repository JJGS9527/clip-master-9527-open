'use strict'
;(() => {
  const {groups, credits} = window.CLIP_SHOWCASE
  const el = id => document.getElementById(id)
  const video = el('video'), raw = el('raw'), query = el('query'), family = el('family')
  const make = (tag, content, cls) => {
    const node = document.createElement(tag)
    if (content != null) node.textContent = content
    if (cls) node.className = cls
    return node
  }
  const write = (id, text) => { el(id).textContent = text }
  const n2 = n => String(n).padStart(2, '0')
  const path = (g, s) => 'media/skills/' + g.slug + '/' + s.id
  const hash = (g, s) => '#' + g.slug + '/' + s.id
  const match = (keys, q) => keys.join(' ').toLowerCase().includes(q)
  let group, sample, matches = [], choices = [], original = true, syncToken = 0

  function renderFilters() {
    const q = query.value.toLowerCase().trim()
    const box = el('groups'), select = el('choose')
    const last = box.scrollTop
    box.replaceChildren()
    select.replaceChildren()
    matches = []
    let section
    for (const g of groups) {
      const whole = !q || match([g.name, '技能 ' + g.number, '技能' + g.number, g.section, g.slug, g.skill, n2(g.number)], q)
      const list = whole ? g.samples : g.samples.filter(s => match([s.title, s.description, s.group, s.id, s.hint], q))
      if (!list.length) continue
      matches.push({g, list})
      if (section !== g.section) {
        box.append(make('h3', g.section))
        section = g.section
      }
      const btn = make('button')
      btn.append(make('span', n2(g.number), 'idx'), make('span', g.name), make('span', list.length, 'count'))
      btn.dataset.number = g.number
      btn.type = 'button'
      btn.addEventListener('click', () => selectGroup(g, list[0]))
      box.append(btn)
      select.add(new Option(n2(g.number) + '　' + g.name + ' · ' + list.length, g.number))
    }
    box.scrollTop = last
    el('empty').hidden = !!matches.length
    select.disabled = !matches.length
    if (!matches.length) {
      write('pending', '没有搜到匹配项，播放器保留上次选择。')
      el('samples').replaceChildren()
      write('amount', '0 条')
      el('quick').hidden = true
      family.hidden = true
    }
  }

  function selectGroup(g, desired, keepFamily = false, link = true) {
    const result = matches.find(m => m.g === g)
    if (!result) return
    group = g
    for (const b of el('groups').querySelectorAll('button')) b.setAttribute('aria-current', String(+b.dataset.number === g.number))
    el('choose').value = g.number
    const current = el('groups').querySelector('[aria-current=true]')
    if (current) {
      const box = el('groups')
      const distance = current.getBoundingClientRect().top - box.getBoundingClientRect().top
      if (distance < 0 || distance > box.clientHeight - current.offsetHeight) {
        box.scrollTop += distance - box.clientHeight / 2 + current.offsetHeight / 2
      }
    }
    write('number', '技能 ' + n2(g.number))
    write('skill', g.name)
    write('lesson', g.summary)
    write('slug', g.skill)
    const sections = [...new Set(result.list.map(v => v.group).filter(Boolean))]
    const old = keepFamily ? family.value : ''
    family.replaceChildren(new Option('全部样式', ''))
    for (const section of sections) family.add(new Option(section, section))
    family.hidden = sections.length < 2
    if (sections.includes(old)) family.value = old
    choices = result.list.filter(s => !family.value || s.group === family.value)
    const quick = el('quick')
    quick.replaceChildren()
    quick.hidden = choices.length < 2
    if (choices.length <= 10 && choices.reduce((sum, c) => sum + c.title.length, 0) <= 42) {
      for (const [i, s] of choices.entries()) {
        const btn = make('button', s.title)
        btn.type = 'button'
        btn.dataset.index = i
        btn.addEventListener('click', () => setSample(s))
        quick.append(btn)
      }
    } else {
      const select = make('select')
      select.setAttribute('aria-label', '快速切换样式')
      for (const [i, s] of choices.entries()) select.add(new Option((i+1)+' / '+choices.length+'　'+s.title, i))
      select.addEventListener('change', () => setSample(choices[+select.value]))
      quick.append(select)
    }
    el('samples').classList.toggle('tall', choices.every(s => s.portrait))
    el('samples').replaceChildren()
    for (const [index, s] of choices.entries()) {
      const btn = make('button', null, 'card')
      btn.type = 'button'
      btn.dataset.index = index
      btn.setAttribute('aria-label', s.title + (s.sound ? '，有声' : '，无声'))
      const wrap = make('span', null, 'poster')
      const img = make('img')
      img.src = path(g, s) + '.webp'
      img.loading = 'lazy'
      img.decoding = 'async'
      img.alt = ''
      const time = make('time', s.seconds.toFixed(1) + 's')
      time.dateTime = 'PT' + s.seconds + 'S'
      wrap.append(img, time)
      btn.append(wrap, make('strong', s.title))
      btn.addEventListener('click', () => setSample(s, true, true))
      el('samples').append(btn)
    }
    write('amount', choices.length === g.samples.length ? choices.length + ' 条' : choices.length + ' / ' + g.samples.length + ' 条')
    write('pending', query.value.trim() ? '找到 ' + matches.length + ' 个技能，共 ' + matches.reduce((a, m) => a + m.list.length, 0) + ' 条匹配样片。' : '')
    setSample(choices.includes(desired) ? desired : choices[0], link)
  }

  function setSample(s, link = true, fromGrid = false) {
    if (!s) return
    sample = s
    const g = group
    const index = choices.indexOf(s)
    const file = path(g, s)
    video.pause()
    raw.pause()
    video.removeAttribute('src')
    video.poster = file + '.webp'
    video.src = file + '.mp4'
    video.load()
    video.defaultPlaybackRate = video.playbackRate = +el('speed').value
    video.setAttribute('aria-label', g.name + '，' + s.title + (s.sound ? '，有声样片' : '，无声样片'))
    el('file').href = file + '.mp4'
    el('share').href = hash(g, s)
    write('share', '复制样片链接')
    el('playerror').hidden = true
    el('stage').classList.toggle('tall', !!s.portrait)
    el('sync').hidden = g.number !== 1
    el('sensitive').hidden = !s.flash
    compare()
    el('prev').disabled = el('next').disabled = choices.length < 2
    write('ordinal', (index + 1) + ' / ' + choices.length)
    write('type', s.group || g.section)
    write('now', s.title)
    write('detail', s.description)
    write('hint', s.hint || s.id)
    el('meta').replaceChildren(...[
      s.portrait ? '9:16' : '16:9', s.seconds.toFixed(2) + ' 秒', s.sound ? '有声' : '无声'
    ].map(value => make('span', value)))
    el('credits').replaceChildren()
    for (const id of s.sources || []) {
      const a = make('a', credits[id].author + ' · ' + id + ' ↗')
      a.href = credits[id].url
      a.target = '_blank'
      a.rel = 'noopener noreferrer'
      el('credits').append(a)
    }
    if (!s.sources?.length) write('credits', '图形、角色与声音的制作说明见素材来源文档。')
    const shortcut = el('quick').querySelector('select')
    if (shortcut) shortcut.value = index
    else for (const b of el('quick').children) b.setAttribute('aria-current',String(+b.dataset.index === index))
    for (const b of el('samples').children) b.setAttribute('aria-current', String(+b.dataset.index === index))
    document.title = s.title + ' · ' + g.name + ' · 剪辑高手9527 开源版'
    if (link && location.hash !== hash(g, s)) history.replaceState(null, '', hash(g, s))
    if (fromGrid && el('screen').getBoundingClientRect().top < -30) el('workspace').scrollIntoView({block:'start'})
  }

  function isPair() { return group?.number === 1 && original }
  function align(force) {
    if (!isPair() || raw.readyState < 1) return
    if (force || Math.abs(video.currentTime - raw.currentTime) > 0.09) raw.currentTime = video.currentTime
    raw.playbackRate = video.playbackRate
  }
  function runPair() {
    if (!isPair() || video.paused) return
    const token = ++syncToken
    raw.play().then(() => {
      if (token === syncToken) align(true)
    }).catch(e => {
      if (token === syncToken && e.name !== 'AbortError') write('pending', '原片未能同步播放，可先关闭原片对照。')
    })
  }
  function compare() {
    const on = isPair()
    el('pair').hidden = el('after').hidden = !on
    el('stage').classList.toggle('paired', on)
    el('sync').setAttribute('aria-pressed', String(on))
    raw.muted = true
    if (!on) {
      syncToken++
      raw.pause()
      return
    }
    if (!raw.hasAttribute('src')) {
      raw.poster = 'media/skills/original/visual.webp'
      raw.src = 'media/skills/original/visual.mp4'
    }
    if (video.paused && video.currentTime < .05) {
      raw.load()
      return
    }
    if (raw.readyState < 1) raw.preload = 'auto'
    align(true)
    runPair()
  }
  video.addEventListener('error', () => { if (video.error) el('playerror').hidden = false })
  video.addEventListener('playing', runPair)
  for (const event of ['pause', 'waiting', 'ended']) video.addEventListener(event, () => { syncToken++; raw.pause() })
  for (const event of ['seeked', 'ratechange', 'timeupdate']) video.addEventListener(event, () => align(event !== 'timeupdate'))
  raw.addEventListener('loadedmetadata', () => align(true))
  el('sync').addEventListener('click', () => { original = !original; compare() })
  el('repeat').addEventListener('click', () => {
    video.loop = !video.loop
    el('repeat').setAttribute('aria-pressed', String(video.loop))
  })
  el('speed').addEventListener('change', ev => { video.playbackRate = Number(ev.target.value) })
  el('share').addEventListener('click', async ev => {
    ev.preventDefault()
    try {
      await navigator.clipboard.writeText(el('share').href)
      write('share', '已复制')
      setTimeout(() => write('share', '复制样片链接'), 1600)
    } catch {
      write('pending', '样片链接　' + el('share').href)
    }
  })
  for (const [name, increment] of [['prev', -1], ['next', 1]]) {
    el(name).addEventListener('click', () => {
      const index = (choices.indexOf(sample) + increment + choices.length) % choices.length
      setSample(choices[index])
    })
  }
  el('choose').addEventListener('change', ev => selectGroup(groups[+ev.target.value - 1]))
  family.addEventListener('change', () => selectGroup(group, sample, true))
  function search() {
    renderFilters()
    el('prev').disabled = el('next').disabled = !matches.length
    if (matches.length) {
      const item = matches.find(m => m.g === group) || matches[0]
      selectGroup(item.g, item.list.includes(sample) ? sample : item.list[0])
    }
  }
  query.addEventListener('input', ev => { if (!ev.isComposing) search() })
  query.addEventListener('compositionend', search)
  el('reset').addEventListener('click', () => { query.value = ''; search(); query.focus() })
  function restore() {
    query.value = ''
    renderFilters()
    const [key, id] = location.hash.slice(1).split('/')
    const g = groups.find(item => item.slug === key || String(item.number) === key) || groups[0]
    selectGroup(g, g.samples.find(s => s.id === id), false, false)
  }
  window.addEventListener('hashchange', restore)
  restore()
})()
