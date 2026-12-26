// node --test scripts/test-account-desk.mjs。离线数据，不接触真实账号、平台或用户配置。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, renameSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import { buildSync } from 'esbuild'

const source = resolve('apps/desktop/src')
const work = resolve('./临时文件/账号管理回归')
mkdirSync(work, { recursive: true })
const dir = mkdtempSync(join(work, 'run-'))
const bundle = join(dir, 'api.mjs')
buildSync({
  stdin: { resolveDir: source, contents: [
    "export { AccountBook, saveExportCopy } from './main/accountDesk/book'",
    "export { buildMcpToolList, isMcpForwardable, setMcpAccountTools } from './shared/mcp'",
    "export { fillDesktop } from './main/autoPublish/desktopFlow'"
  ].join('\n') },
  outfile: bundle, platform: 'node', format: 'esm', bundle: true, target: 'node22',
  alias: { '@kb/project-schema': resolve('packages/project-schema/src/index.ts') }
})
const { AccountBook, saveExportCopy, buildMcpToolList, isMcpForwardable, setMcpAccountTools, fillDesktop } = await import(pathToFileURL(bundle))
process.on('exit', () => rmSync(dir, { recursive: true, force: true }))

async function fixture() {
  const base = mkdtempSync(join(dir, 'case-'))
  const folder = join(base, 'series')
  mkdirSync(folder)
  const book = new AccountBook(join(base, 'state.json'))
  const a = book.account({ id: '', name: '甲', platform: '抖音', note: '每周三' })
  const s = await book.series({ id: '', name: '系列', folder, accountId: a.id, remote: '' })
  const file = join(folder, '作品 第08集 - 八.mp4')
  writeFileSync(file, 'test-video')
  return { base, folder, book, a, s, file }
}

test('仅显式清单允许访问一层项目成片，绑定抖音合集且不递归收录素材', async () => {
  const { base, folder } = await fixture()
  const path = join(base, 'batch.json')
  const book = new AccountBook(join(base, 'import.json'))
  const sheet = { format: 'kb-account-series/1', platform: '抖音', account: '甲', channel: 'desktop', series: '宣传片',
    remote: '教程合集', folder: '.', items: [{ file: 'series/作品 第08集 - 八.mp4', title: '第八课',
      hash: createHash('sha256').update('test-video').digest('hex') }] }
  const read = async () => { writeFileSync(path, JSON.stringify(sheet)); await book.importSheet(path) }
  await assert.rejects(read, /视频名/)
  sheet.projectFolders = true
  writeFileSync(join(folder, '素材.mp4'), 'raw')
  await read()
  await book.scan()
  assert.equal(book.data.videos.length, 1)
  assert.equal(book.data.series[0].remote, '教程合集')
  sheet.remote = '另一合集'
  await assert.rejects(read, /平台合集/)
  sheet.remote = '教程合集'
  for (const file of ['../other.mp4', 'x/y/a.mp4', 'B:foo.mp4', './foo.mp4']) {
    sheet.items[0].file = file
    await assert.rejects(read, /视频名/)
  }
})

test('账号管理默认关闭，显式开启才可查询、送审、请求发布，关闭后撤销', (t) => {
  t.after(() => setMcpAccountTools(false))
  for (const mode of ['core', 'all']) {
    setMcpAccountTools(false)
    assert(!buildMcpToolList(mode).some(tool => tool.name.startsWith('account_')))
    for (const name of ['account_list', 'account_request_review', 'account_publish']) assert(!isMcpForwardable(name))
    setMcpAccountTools(true)
    const tools = buildMcpToolList(mode).filter(t => t.name.startsWith('account_'))
    assert.deepEqual(tools.map(t => t.name).sort(), ['account_list', 'account_publish', 'account_request_review'])
    assert.deepEqual(tools.find(t=>t.name==='account_request_review').inputSchema.required, ['videoId', 'seriesId'])
    assert(isMcpForwardable('account_request_review'))
    assert(!isMcpForwardable('account_approve'))
    assert(isMcpForwardable('account_publish'))
    assert.equal(tools.find(t=>t.name==='account_list').inputSchema.properties.verifyReceipt.type,'boolean')
    assert.deepEqual(tools.find(t=>t.name==='account_publish').inputSchema.required, ['videoId','revision','title','accountId','accountName','seriesId','collection'])
  }
})

test('两账号共用目录，同账号重复内容只入库一次，历史重启可查', async () => {
  const { folder, book, s, file } = await fixture()
  const other = book.account({ id: '', name: '乙', platform: '视频号', note: '' })
  await book.series({ ...s, accountId: other.id, id: '' })
  writeFileSync(join(folder, '副本.mp4'), readFileSync(file))
  writeFileSync(join(folder, '作品 第10集 - 十.mp4'), 'ten')
  await book.scan()
  assert.equal(book.data.videos.length, 4)
  const first = book.list({ type: 'list' }).series[0].next
  assert.match(first.file, /08/)
  const v = book.video(first.videoId)
  await book.record(v, Date.now(), '人工核对')
  await assert.rejects(book.request(v, s.id, 'Agent'), /已发布/)
  book.save()
  const restored = new AccountBook(book.file)
  await restored.scan()
  const list = restored.list({ type: 'list' })
  assert.equal(list.series[0].published, 1)
  assert.equal(list.series[1].published, 0)
  assert.match(list.series[0].next.file, /10/)
  assert.match(list.series[1].next.file, /08/)
  assert.equal(list.accounts[0].note, '每周三')
})
test('AI 成片送审、拒绝、再次批准，填写中断后仍待核实且不可重试', async () => {
  const { base, book, s } = await fixture()
  const path = join(base, 'export.mp4')
  writeFileSync(path, 'fresh')
  const [v] = await book.receive([path], 'AI 导出')
  assert.equal(v.seriesId, '')
  await assert.rejects(book.approve(v))
  await book.request(v, s.id, 'Agent')
  const rev = v.revision
  await book.request(v, s.id, 'Agent')
  assert.equal(v.revision, rev)
  book.reject(v, '补封面', false)
  assert.throws(() => book.video(v.id, rev))
  assert.match(book.list({ type: 'list', videoId: v.id }).videos[0].message, /补封面/)
  await book.request(v, s.id, 'Agent')
  await book.approve(v)
  assert.equal(v.status, 'approved')
  assert.equal(v.published, undefined)
  await book.beginFill(v)
  book.save()
  const restored = new AccountBook(book.file)
  const pending = restored.video(v.id)
  assert.equal(pending.status, 'verify')
  assert.equal(restored.list({ type: 'list' }).series[0].next, null)
  await assert.rejects(restored.request(pending, s.id, 'Agent'))
  await assert.rejects(restored.beginFill(pending))
  await restored.record(pending, Date.now(), '已核对')
  await assert.rejects(restored.record(pending, Date.now(), '重复登记'))
})
test('换封面、替换原视频和改账号均不能继承批准', async () => {
  const { book, s, file, a } = await fixture()
  const cover = file.slice(0, -4) + '-4x3.png'
  writeFileSync(cover, 'original')
  const [v] = await book.receive([file], 'AI 导出')
  assert.equal(v.landscape, cover)
  await book.request(v, s.id, 'Agent')
  assert.throws(() => book.account({ ...a, name: '另一账号' }))
  writeFileSync(cover, 'changed')
  await assert.rejects(book.approve(v), /资料已变动/)
  book.reject(v, '', false)
  await book.request(v, s.id, 'Agent')
  await book.approve(v)
  writeFileSync(file, 'different')
  await assert.rejects(book.beginFill(v), /视频已更换/)
  await book.scan()
  await book.scan()
  assert(v.missing)
  assert.equal(v.status, 'returned')
  assert.equal(book.data.videos.length, 2)
  assert.equal(book.data.videos[1].status, 'ready')
})
test('改名保留回执，同一集重新编码也不推荐或送审', async () => {
  const { folder, book, s, file } = await fixture()
  const v = await book.add(file, s.id, '目录扫描')
  await book.record(v, Date.now(), '')
  renameSync(file, join(folder, '改名 第08集 - 八.mp4'))
  await book.scan()
  assert.equal(book.data.videos.length, 1)
  assert.equal(v.missing, false)
  writeFileSync(file, 'encode2')
  const replacement = await book.add(file, s.id, '目录扫描')
  assert.equal(book.list({ type: 'list' }).series[0].next, null)
  await assert.rejects(book.request(replacement, s.id, 'Agent'), /同一集/)
})
test('同一账号同一期跨版换名、换编码依旧拦截，其他合集可以有同一期号', async () => {
  const { base, folder, book, s } = await fixture()
  const add = async (series, name, title) => {
    const path = join(series.folder, name)
    writeFileSync(path, title)
    const v = await book.add(path,series.id,'运营目录')
    book.edit(v,series.id,{...v,title})
    return v
  }
  const first = await add(s,'阿风AGI 第03期 第2版 - 测试.mp4','地心快递')
  await book.record(first,Date.now(),'回执')
  const archive = join('第03期-穿过地心的快递','第3版','成片')
  mkdirSync(join(folder,archive),{recursive:true})
  const replacement = await add(s,join(archive,'重新导出.mp4'),'新标题')
  await assert.rejects(book.request(replacement,s.id,'Agent'), /同一集/)
  assert.equal(book.list({type:'list'}).series[0].next,null)
  const other = await book.series({...s,id:'',name:'另一合集',folder:base})
  const dupe = await add(other,'第07期.mp4','地心 快递')
  await assert.rejects(book.request(dupe,other.id,'Agent'), /同标题/)
  const valid = await add(other,'第03期.mp4','新合集的第三期')
  await book.request(valid,other.id,'Agent')
  assert.equal(valid.status,'review')
})
test('提交前落盘后重启，另一窗口不能覆盖或重新提交，同期新版本也被拦截',async()=>{
  const {folder,book,s,file}=await fixture()
  const v=await book.add(file,s.id,'测试')
  await book.request(v,s.id,'Agent')
  await book.approve(v)
  await book.beginFill(v)
  book.save()
  const stale = new AccountBook(book.file)
  book.markSubmitting(v.id,v.revision)
  book.save()
  assert.throws(()=>stale.save(), /其他窗口/)
  const restored = new AccountBook(book.file)
  const row=restored.video(v.id)
  assert.equal(row.submissionPending,true)
  assert.throws(()=>restored.markSubmitting(v.id,row.revision),/不可重复提交/)
  await assert.rejects(restored.resumeSeal(row),/不确定是否已提交/)
  const newFile=join(folder,'第08期 另一版.mp4')
  writeFileSync(newFile,'different')
  const another=await restored.add(newFile,s.id,'测试')
  await assert.rejects(restored.request(another,s.id,'Agent'),/同一集/)
})
test('手动归类不被目录扫描覆盖，原文件不移动', async () => {
  const { book, s, base, file } = await fixture()
  const v = await book.add(file, s.id, '目录扫描')
  const other = await book.series({ ...s, id: '', folder: base, name: '新合集' })
  book.edit(v, other.id, v)
  await book.scan()
  assert.equal(book.data.videos.length, 1)
  assert.equal(v.seriesId, other.id)
  assert.equal(v.path, file)
})
test('账号未核实时在点击上传前停止，页面切换空响应可安全重读', async () => {
  const events = []
  let call = 0
  const ui = { scan: async () => ++call === 1 ? {} : { url: 'https://creator.douyin.com/creator-micro/content/manage',
    nodes: [{ name: '作品发布', kind: 'Button' }, { name: '另一个账号', kind: 'Text' }] },
    act: async op => events.push(op) }
  await assert.rejects(fillDesktop(ui, { account: '甲', requireAccountBeforeUpload: true, autoSubmit: false,
    copy: { title: '稿件', description: '', tags: [] } }, new AbortController().signal, () => {}, () => assert.fail()),
  /未能核对抖音账号/)
  assert.deepEqual(events, ['attach'])
})
test('同一账号切换通道保留历史，审批时禁止切换，旧数据默认桌面版',async()=>{
  const {book,a,s,file}=await fixture()
  const v=await book.add(file,s.id,'扫描')
  await book.request(v,s.id,'用户')
  assert.throws(()=>book.account({...a,channel:'edge'}),/切换发布通道/)
  book.reject(v,'重新核对',false)
  await book.record(v,Date.now(),'已发布')
  delete a.channel
  delete v.publishedVia
  book.save()
  const old=new AccountBook(book.file)
  assert.equal(old.data.accounts[0].channel,'desktop')
  old.account({...a,channel:'edge'})
  assert.equal(old.data.videos[0].publishedVia,'desktop')
  assert.throws(()=>old.account({...a,id:'',channel:'edge'}),/同名/)
})
test('两位集数、同名双封面与发布文案随文件收录，视频哈希变化后旧文案失效',async()=>{
  const {book,folder,s}=await fixture()
  const stem=join(folder,'34 塞拉利昂')
  const path=stem+'.mp4'
  writeFileSync(path,'video-34')
  writeFileSync(stem+'-3x4.png','p')
  writeFileSync(stem+'-4x3.png','l')
  const copy={title:'为自由建的城',description:'地图 #历史'}
  await saveExportCopy(path,copy)
  const v=await book.add(path,s.id,'导出')
  assert.equal(v.title,copy.title)
  assert.equal(v.description,copy.description)
  assert.equal(v.portrait,stem+'-3x4.png')
  assert.equal(v.landscape,stem+'-4x3.png')
  writeFileSync(path,'video-34-b')
  const newer=await book.add(path,s.id,'扫描')
  assert.equal(newer.title,'塞拉利昂')
  assert.equal(newer.description,'')
  assert(book.warnings.some(w=>w.includes('不匹配')))
})
test('清单再次导入时补入已确认回执，不生成重复条目',async()=>{
  const {book,a,s,file,base}=await fixture()
  const v=await book.add(file,s.id,'扫描')
  const sheet={format:'kb-account-series/1',platform:'抖音',account:a.name,channel:'desktop',series:s.name,folder:'series',
    items:[{file:'作品 第08集 - 八.mp4',hash:v.hash,title:'题目',description:'配文',ai:true}]}
  const p=join(base,'sheet.json')
  writeFileSync(p,JSON.stringify(sheet))
  await book.importSheet(p)
  sheet.items[0].published=new Date().toISOString()
  sheet.items[0].receipt='已核实的回执'
  writeFileSync(p,JSON.stringify(sheet))
  await book.importSheet(p)
  assert.equal(v.status,'published')
  assert.equal(v.receipt,'已核实的回执')
  assert.equal(book.data.videos.length,1)
})

test('另一窗口的旧台账不能覆盖提交标记，重启后不能重复发送或续填', async()=>{
 const {book,s,file}=await fixture()
 const v=await book.add(file,s.id,'离线'); await book.request(v,s.id,'user'); await book.approve(v); await book.beginFill(v);book.save()
 const old=new AccountBook(book.file)
 book.markSubmitting(v.id,v.revision);book.save()
 assert.throws(()=>old.save(),/其他窗口/)
 const restored=new AccountBook(book.file); const pending=restored.video(v.id)
 assert.equal(pending.submissionPending,true)
 assert.throws(()=>restored.markSubmitting(v.id,pending.revision),/重复提交/)
 await assert.rejects(restored.resumeSeal(pending))
 await restored.record(pending,Date.now(),'回执核对',true)
 assert.equal(pending.status,'published');assert.equal(pending.submissionPending,undefined)
})
