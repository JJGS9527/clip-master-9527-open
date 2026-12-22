import { app } from 'electron'
import { mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

// 先定位开源版自己的目录，再载入日志、存储、插件和账号模块。
// 便携版与源码版均不读取或迁移别的安装目录中的设置。
const parent = app.isPackaged ? dirname(process.execPath) : resolve(app.getAppPath(), '../../..')
const custom = app.commandLine.getSwitchValue('user-data-dir').trim()
const profile = custom ? resolve(custom) : join(parent, '用户数据')
const temp = join(profile, 'Temp')
// Electron 会把应用名拼进 User-Agent，HTTP 头必须能按字节编码。窗口标题单独使用中文。
app.setName('ClipMaster9527Open')
if (process.platform === 'win32') app.setAppUserModelId('com.kb.clipmaster9527.open')
for (const [key, path] of [
  ['userData', profile],
  ['sessionData', profile],
  ['logs', join(profile, 'logs')],
  ['crashDumps', join(profile, 'Crashpad')],
  ['temp', temp]
] as const) {
  mkdirSync(path, { recursive: true })
  app.setPath(key, path)
}
process.env.TEMP = process.env.TMP = process.env.TMPDIR = temp
