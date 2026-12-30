import { app, dialog, safeStorage } from 'electron'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile, rm } from 'node:fs/promises'
import path from 'node:path'
import { agentProtocols, type AgentCatalog, type AgentSetup } from '../shared/localAgents'
import { discoverAgents, resolveAgent, type SavedAgent, type ScanResult } from './localAgentDiscovery'

type Config = { manual: SavedAgent[]; workbuddy?: string }
let cache: ScanResult | undefined
let pending: Promise<ScanResult> | undefined
const configPath = () => path.join(app.getPath('userData'),'editor-agents.json')
async function readSettings(): Promise<Config> {
  try {
    const value = JSON.parse(await readFile(configPath(),'utf8')) as Config
    if (!Array.isArray(value.manual)) throw Error()
    return {manual:value.manual.filter(x=>x && typeof x.path==='string' && typeof x.name==='string' && Object.hasOwn(agentProtocols,x.protocol)),
      workbuddy:typeof value.workbuddy==='string'?value.workbuddy:undefined}
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code==='ENOENT') return {manual:[]}
    throw Error('本机 Agent 配置无法读取，已保留原文件。')
  }
}
async function persist(settings: Config) {
  const file=configPath(), temp=file+'.'+randomUUID()+'.tmp'
  await mkdir(path.dirname(file),{recursive:true})
  try {
    await writeFile(temp,JSON.stringify(settings),'utf8')
    await rename(temp,file)
  } finally { await rm(temp,{force:true}).catch(()=>undefined) }
  cache=undefined
}
function scan(refresh=false) {
  if (pending) return pending
  if (cache && !refresh) return Promise.resolve(cache)
  pending=readSettings().then(settings=>discoverAgents(settings.manual,!!settings.workbuddy))
    .then(found=>{cache=found;return found}).finally(()=>{pending=undefined})
  return pending
}
export async function localAgent(id: string) {
  const entry=(await scan()).resolved.find(v=>v.id===id)
  if (!entry) throw Error('未找到选定的命令，请重新扫描并确认要使用的 Agent。')
  return entry
}
export async function workBuddyToken() {
  const {workbuddy}=await readSettings()
  if (!workbuddy) throw Error('请在「本机 Agent」添加 WorkBuddy 授权。')
  try { return safeStorage.decryptString(Buffer.from(workbuddy,'base64')) }
  catch { throw Error('当前系统无法读取 WorkBuddy 授权，请重新配置。') }
}
let saving=false
export async function configureAgents(input: AgentSetup): Promise<AgentCatalog> {
  if (input.action==='scan') return (await scan(true)).catalog
  if (saving) throw Error('本机 Agent 设置正在保存，请稍后重试。')
  saving=true
  try {
    const settings = await readSettings()
    if (input.action==='add') {
      if (!Object.hasOwn(agentProtocols,input.protocol)) throw Error('请选择支持的连接方式。')
      const result=await dialog.showOpenDialog({title:'选择你信任的 Agent 命令行程序',properties:['openFile'],
        filters:process.platform==='win32'?[{name:'Agent 命令或 npm 入口',extensions:['exe','js','mjs','cjs','cmd','ps1']}]:undefined})
      const file=result.filePaths[0]
      if (result.canceled || !file) return (await scan()).catalog
      const name=(input.name?.trim() || path.parse(file).name).replace(/[\u0000-\u001f]/g,'').slice(0,64)
      if (!await resolveAgent(file,name,input.protocol,true)) throw Error('不能直接启动该文件。请选择命令行程序、Node 入口或标准 npm 启动脚本。')
      settings.manual=[...settings.manual.filter(v=>v.path!==file),{path:file,name,protocol:input.protocol}]
    } else if (input.action==='remove') {
      const item=(await scan()).catalog.items.find(v=>v.custom&&v.id===input.id)
      if (!item) throw Error('只能移除手动添加的 Agent。')
      settings.manual=settings.manual.filter(v=>v.path!==item.path)
    } else if (input.action==='workbuddy') {
      const token=input.token.trim().replace(/^Bearer\s+/i,'')
      if (token && (!safeStorage.isEncryptionAvailable() || (process.platform==='linux' && safeStorage.getSelectedStorageBackend()==='basic_text'))) {
        throw Error('当前系统密钥库不可用，未保存 WorkBuddy 令牌。')
      }
      if (token.length>16384 || /[\r\n]/.test(token)) throw Error('请填写有效的 WorkBuddy 访问令牌。')
      settings.workbuddy=token?safeStorage.encryptString(token).toString('base64'):undefined
    } else throw Error('未知的 Agent 设置操作。')
    if (pending) await pending
    await persist(settings)
    return (await scan(true)).catalog
  } finally { saving=false }
}
