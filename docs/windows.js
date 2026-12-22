'use strict'

const byId = name => document.getElementById(name)
const field = byId('lookup')
const area = byId('area')
const expand = byId('expand')
const groups = [...document.querySelectorAll('.workgroup')]
const normalize = s => s.normalize('NFKC').toLowerCase()
const rows = [...document.querySelectorAll('.workrow')].map(row => {
  const group = row.closest('.workgroup')
  const text = [...row.querySelectorAll('strong, summary span, p')].map(el => el.textContent)
  return {row, group, search:normalize([...text, row.id, group.querySelector('h2').textContent].join(' '))}
})
const initial = new URL(location.href)
let visible = []
function sync(id = '') {
  if (location.protocol === 'file:') return
  const url = new URL(location.href)
  url.hash = id
  url.search = ''
  if (field.value.trim()) url.searchParams.set('q', field.value.trim())
  if (area.value) url.searchParams.set('group', area.value)
  history.replaceState(null, '', url)
}
function buttonText() {
  expand.hidden = !visible.length
  expand.textContent = visible.every(el => el.open) ? '收起匹配项' : '展开匹配项'
}
function filter(update = true) {
  const text = normalize(field.value.trim()).split(/\s+/).filter(Boolean)
  visible = []
  for (const {row,group,search} of rows) {
    row.hidden = !!(area.value && area.value !== group.dataset.area) || !text.every(term => search.includes(term))
    if (!row.hidden) visible.push(row)
  }
  for (const group of groups) {
    const count = group.querySelectorAll('.workrow:not([hidden])').length
    group.hidden = !count
    group.querySelector('small').textContent = count
  }
  byId('summary').textContent = visible.length ? '显示 ' + visible.length + ' / ' + rows.length + ' 条操作说明' : '未找到匹配项，试试减少关键词或重置分类'
  if (update) sync()
  buttonText()
}
function jump() {
  const item = byId(location.hash.slice(1))
  if (!item?.classList.contains('workrow')) return
  if (item.hidden) { field.value = area.value = ''; filter(false); sync(item.id) }
  item.open = true
  item.scrollIntoView({block:'start'})
}
area.value = initial.searchParams.get('group') || ''
field.value = (initial.searchParams.get('q') || '').slice(0,160)
if (area.selectedIndex < 0) area.value = ''
field.addEventListener('input',()=>filter())
area.addEventListener('change',()=>filter())
byId('finder').addEventListener('submit', e=>{e.preventDefault();filter()})
byId('finder').addEventListener('reset', e=>{
  e.preventDefault()
  field.value = area.value = ''
  for (const {row} of rows) row.open = false
  filter()
  field.focus()
})
for (const btn of document.querySelectorAll('.try button')) {
  btn.addEventListener('click',()=>{
    field.value = btn.textContent
    area.value = ''
    filter()
    if (visible.length === 1) visible[0].open = true
  })
}
for (const {row} of rows) row.addEventListener('toggle',buttonText)
expand.addEventListener('click',()=>{
  const open = !visible.every(el=>el.open)
  for (const row of visible) row.open = open
  buttonText()
})
window.addEventListener('hashchange',jump)
filter(false)
jump()
