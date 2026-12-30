const path = require('node:path')
const fs = require('node:fs')
const repo = path.resolve(__dirname, '../..')
const root = path.dirname(repo)
const desktop = path.join(repo, 'apps', 'desktop')
// 引擎与面板共用的交互版本。旧会话继续读取原目录里的延迟加载模块。
const protocol = 3
// Updating the app can change the renderer without changing the relay protocol.
// Keep each release in its own folder so a running older editor can lazy-load safely.
const version = require(path.join(desktop, 'package.json')).version
const out = path.join(repo, '临时文件', 'Codex工作台', 'out-v'+protocol+'-'+version)
const test = process.argv.includes('--check')
const testFolder = test && process.env.KB_PANEL_TEST_FOLDER
const temp = path.join(root, '临时文件', testFolder && /^[\p{L}\p{N}_-]+$/u.test(testFolder) ? testFolder : '剪辑高手9527开源版-Codex工作台')
const workspace = path.join(root, 'Codex剪辑工作台-开源版')
const home = test ? path.join(temp, '自检') : workspace
const regularLink = path.join(workspace, '应用数据', 'panel.json')
const profile = path.join(home, '应用数据')
const link = path.join(profile, 'panel.json')
const settings = path.join(profile, 'storage-settings.json')
const connection = path.join(profile, 'mcp', 'connection.json')
const log = path.join(temp, test ? '自检.log' : '工作台.log')
function prepare() {
  for (const dir of [temp, profile]) fs.mkdirSync(dir, {recursive:true})
  Object.assign(process.env,{ TEMP:temp, TMP:temp, TMPDIR:temp, npm_config_cache: process.env.npm_config_cache || path.join(root,'临时文件','缓存','npm'), KB_OPEN_LIB_ROOT: process.env.KB_OPEN_LIB_ROOT || path.join(root, '库') })
  const config = { projectDir:path.join(home,'工程'), exportDir:path.join(home,'导出'), cacheRoot:path.join(temp,test?'自检缓存':'缓存'), assetRoot:path.join(home,'资产') }
  if (!fs.existsSync(settings)) {
    for (const dir of Object.values(config)) fs.mkdirSync(dir,{recursive:true})
    fs.writeFileSync(settings, JSON.stringify(config, null, 2), {flag:'wx'})
  }
}
module.exports = {repo, root, desktop, out, protocol, version, temp, test, home, profile, connection, link, regularLink, log, prepare}
