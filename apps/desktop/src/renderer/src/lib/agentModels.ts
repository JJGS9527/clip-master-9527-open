import { LOCAL_MODEL_PACKS } from '../../../shared/localModelPacks'
import { ENGINE_PACKS } from '../../../shared/enginePacks'

type Entry = { provider: string; modelId: string; installed: boolean; name?: string; kind?: string; components?: number; bytes?: number; running?: boolean; requires?: string[]; needsNvidia?: boolean }
type Receipt = { ok: boolean; message: string }
const inflight = new Map<string, Promise<Receipt>>()

/** Only expose the editor's own catalog. Never accept a URL, script or destination from an agent. */
export async function listLocalCatalog(args: Record<string, unknown>) {
  const provider = String(args.provider ?? '').trim()
  const q = String(args.query ?? '').trim().toLowerCase()
  const api = window.desktop
  const want = (id: string) => !provider || provider === id
  const items: Entry[] = []
  const errors: string[] = []
  const general = LOCAL_MODEL_PACKS.filter(p => want(p.providerId))
  if (general.length) {
    const [files,settings] = await Promise.all([api.localModelInventory(),api.getApiSettings()])
    const installed = new Set(files)
    for (const pack of general) {
      const model = settings.providers[pack.providerId]?.models.find(m => m.id === pack.id)
      items.push({ provider:pack.providerId, modelId:pack.id, installed:installed.has(pack.providerId + ':' + pack.id),
        name:model?.name, kind:model?.kind, components:pack.extraFiles?.length ?? 0 })
    }
  }
  if (want('audiounderstand')) {
    try {
      const audio = await api.audioModelsStatus()
      for (const id of ['clap','caption'] as const) {
        const a = audio[id]
        items.push({ provider:'audiounderstand', modelId:id, name:id === 'clap' ? '音效检索' : '听音描述',
          installed:a.installed, bytes:a.bytes, running:a.downloading })
      }
    } catch { errors.push('听音模型状态读取失败') }
  }
  if (want('lipsync')) {
    try {
      const { musetalk } = await api.lipSyncStatus()
      items.push({provider:'lipsync',modelId:'musetalk',name:'口型同步',installed:musetalk.installed,running:musetalk.downloading})
    } catch { errors.push('口型模型状态读取失败') }
  }
  if (want('engine')) {
    try {
      const {packs} = await api.engineList()
      for (const p of packs) items.push({provider:'engine',modelId:p.id,name:p.name,installed:p.installed,
        running:p.running,bytes:p.downloadBytes,requires:p.requires,needsNvidia:p.needsNvidia})
    } catch { errors.push('引擎状态读取失败') }
  }
  const matches = items.filter(p => (!q || [p.provider,p.modelId,p.name,p.kind].join(' ').toLowerCase().includes(q)) &&
    (!args.missingOnly || !p.installed))
  return {ok:!errors.length,errors,total:matches.length,models:matches,
    message:'installed 只表示文件齐全。缺少任务所需的包时直接用 install_model，传相同的 provider 和 modelId。安装后重试原步骤。'}
}

export async function installLocalCatalogItem(args: Record<string, unknown>) {
  const provider = String(args.provider ?? '').trim()
  const modelId = String(args.modelId ?? '').trim()
  const key = provider + ':' + modelId
  const api = window.desktop
  const pack = LOCAL_MODEL_PACKS.find(p => p.id === modelId && p.providerId === provider)
  const install = async (): Promise<Receipt> => {
    if (pack) return api.downloadLocalModel(pack.providerId, pack.id)
    const exists = { ok:true,message:'所需文件已经安装，无需重复下载。' }
    if (provider === 'lipsync' && modelId === 'musetalk') {
      if ((await api.lipSyncStatus()).musetalk.installed) return exists
      return api.lipSyncDownload()
    }
    if (provider === 'audiounderstand' && (modelId === 'clap' || modelId === 'caption')) {
      if ((await api.audioModelsStatus())[modelId].installed) return exists
      return api.audioModelsDownload(modelId)
    }
    if (provider === 'engine' && ENGINE_PACKS.some(p => p.id === modelId)) {
      const state = await api.engineList()
      const engine = state.packs.find(p=>p.id === modelId)
      if (engine?.needsNvidia && !state.nvidia.ok) return {ok:false,message:'本机没有可用的 NVIDIA 显卡，请选兼容的 CPU 或 Vulkan 引擎。'}
      if (engine?.installed && engine.requires.every(id=>state.packs.some(p=>p.id===id && p.installed))) return exists
      return api.engineDownload(modelId)
    }
    return {ok:false,message:'未登记的模型或引擎，请先用 list_local_models 核对 provider 和 modelId。'}
  }
  if (!inflight.has(key)) inflight.set(key,install().finally(()=>inflight.delete(key)))
  const {ok,message} = await inflight.get(key)!
  return {ok,message,provider,modelId,...(ok && {next:'已就绪，请继续原任务，不要重复下载。'})}
}
