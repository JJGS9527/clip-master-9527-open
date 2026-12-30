import { registerGsDesigns } from '@kb/preview-engine'
import { toolEditor as useEditor } from '../store'
import { markHistory } from './history'
import { planGs,gsInput } from './gsPlan'
import { programDirection } from './gsProgram'
import { resolveSubjects } from './gsSubject'
import { askDirector } from './gsDirector'

export async function applyGs(args: Record<string,unknown>,progress?:(s:string)=>void) {
  if (typeof args.key !== 'string') throw Error('请用 gsmotion_list 选择风格 key')
  const before = useEditor.getState()
  const loaded = await window.desktop.gsLoad(args.key)
  if (useEditor.getState().project !== before.project) throw Error('读取风格时工程已改变，请重新编排')
  const director=loaded.data.rules.director
  const auto=!loaded.program&&director&&!args.picks?planGs(before.project,loaded,{...args,dryRun:true},before.selectedClipId):undefined
  const direction=loaded.program&&!args.picks
    ?await programDirection(loaded,gsInput(before.project,loaded,args,before.selectedClipId),progress)
    :director&&auto?await askDirector(auto.report.shots.map(s=>s.text),director,loaded.digest,progress):undefined
  progress?.('正在核验布局和时间线')
  if(useEditor.getState().project!==before.project)throw Error('AI 编排期间工程已改变，请重新编排')
  const result = planGs(before.project, loaded, args, before.selectedClipId,direction)
  let subjects: Awaited<ReturnType<typeof resolveSubjects>> = []
  if (result.project) {
    const unchanged=()=>{if(useEditor.getState().project!==before.project)throw Error('分析期间工程已改变，未落轨，请重新编排')}
    subjects=await resolveSubjects(result,unchanged)
    unchanged()
    registerGsDesigns(result.project)
    markHistory('应用风格 · ' + loaded.manifest.name)
    useEditor.setState({ project: result.project, selectedClipId: result.first.id, selectedClipIds: [result.first.id],
      selectedTrackId: result.first.trackId, status: '已应用「' + loaded.manifest.name + '」 · ' + result.report.shots.length + ' 个镜头' })
  }
  return { ok: true, dryRun: !result.project, subjects, ...result.report, filmPackageName: loaded.manifest.name }
}
export async function runGs(name: string, args: Record<string,unknown>) {
  try {
    if (name === 'gsmotion_import') {
      if (typeof args.path !== 'string') throw Error('请提供风格包完整路径')
      return { ok: true, ...await window.desktop.gsInstall(args.path) }
    }
    if (name === 'gsmotion_list') return { ok: true, ...await window.desktop.gsList() }
    return await applyGs(args)
  } catch (err) { return { ok: false, message: err instanceof Error ? err.message : String(err) } }
}
