import { randomUUID } from 'node:crypto'
import type { InferenceJob, InferenceKind, InferenceState, MemorySample } from '../shared/inference'

export type ResourceNeed = {
  kind: InferenceKind
  name: string
  detail?: string
  locks?: readonly string[]
  ramMiB: number
  vramMiB: number
  gpu?: number
  exclusiveGpu?: boolean
  supportsOffload?: boolean
  key?: string
  signal?: AbortSignal
  onQueued?: (reason: string) => void
}
type Entry = {
  job: InferenceJob
  request: ResourceNeed
  run: () => Promise<unknown>
  resolve: (value: unknown) => void
  reject: (error: Error) => void
  unsubscribe?: () => void
  blockedAt?: number
  reclaimed?: boolean
  overtaken: number
}
type Options = {
  sample: () => Promise<MemorySample>
  reclaim?: () => void | Promise<void>
  changed?: (snapshot: InferenceState) => void
  intervalMs?: number
  pressureLimitMs?: number
  maxRunning?: number
}

const reserveRam = (total:number) => Math.max(768, Math.min(4096,Math.ceil(total*.1)))
const reserveVram = (total:number) => Math.max(384, Math.min(1536,Math.ceil(total*.08)))
const sum = (jobs: Entry[], key:'ramMiB'|'vramMiB') => jobs.reduce((n,e)=>n+e.job[key],0)
const publicJob = (e:Entry):InferenceJob => ({ ...e.job })
function cancelled(): Error { return Object.assign(new Error('本地模型排队任务已取消'), { name:'AbortError' }) }

/** One process-wide admission point for model engines. In-flight allocations are
 * counted from the pre-launch sample as well as live free memory. This handles
 * both slow CUDA allocation and processes which already allocated their model.
 */
export class InferenceQueue {
  private waiting: Entry[] = []
  private running = new Set<Entry>()
  private sample?: MemorySample
  private baseline?: MemorySample
  private timer?: ReturnType<typeof setTimeout>
  private pumping = false
  private pending = false
  private closed = false
  constructor(private options: Options) {}

  snapshot(): InferenceState {
    return {
      waiting: this.waiting.map(publicJob), running: Array.from(this.running,publicJob),
      ...(this.sample ? { resources: this.sample } : {})
    }
  }
  private emit():void {
    try { this.options.changed?.(this.snapshot()) } catch { /* a closing window cannot block admission */ }
  }
  private drop(entry: Entry, reason: Error): boolean {
    const i = this.waiting.indexOf(entry)
    if (i<0) return false
    this.waiting.splice(i,1)
    entry.unsubscribe?.()
    entry.reject(reason)
    this.emit()
    return true
  }
  cancel(id: string): boolean {
    const entry=this.waiting.find(e=>e.job.id===id)
    if (!entry || !this.drop(entry,cancelled())) return false
    this.wake()
    return true
  }
  cancelKey(key: string): boolean {
    const entry=key && this.waiting.find(e=>e.request.key===key)
    return entry ? this.cancel(entry.job.id) : false
  }
  close(): void {
    this.closed=true
    if (this.timer) clearTimeout(this.timer)
    for (const e of [...this.waiting]) this.drop(e,cancelled())
  }
  enqueue<T>(request: ResourceNeed, run: ()=>Promise<T>): Promise<T> {
    if (this.closed || request.signal?.aborted) return Promise.reject(cancelled())
    if (!Number.isFinite(request.ramMiB) || !Number.isFinite(request.vramMiB) || request.ramMiB<=0 || request.vramMiB<0) {
      return Promise.reject(new Error('模型资源估算无效'))
    }
    if (request.key && [...this.waiting,...this.running].some(e=>e.request.key===request.key)) {
      return Promise.reject(new Error('模型任务标识重复'))
    }
    return new Promise<T>((resolve,reject)=>{
      const job: InferenceJob = {
        id:randomUUID(),name:request.name,kind:request.kind,detail:request.detail?.slice(0,90),
        ramMiB:Math.ceil(request.ramMiB),vramMiB:Math.ceil(request.vramMiB),gpu:request.gpu??0,
        created:Date.now(),waitingFor:'正在检查可用内存与显存'
      }
      const entry:Entry={job,request,run,resolve:value=>resolve(value as T),reject,overtaken:0}
      const signal=request.signal
      if(signal){
        const abort=()=>this.cancel(job.id)
        signal.addEventListener('abort',abort,{once:true})
        entry.unsubscribe=()=>signal.removeEventListener('abort',abort)
      }
      this.waiting.push(entry)
      this.emit()
      this.wake()
    })
  }
  /** Called after a release, a new request, or fresh system telemetry. */
  wake(): void {
    if(this.closed)return
    if(this.timer) clearTimeout(this.timer)
    this.timer=undefined
    if(this.pumping){ this.pending=true;return }
    if(!this.waiting.length)return
    this.pumping=true
    void this.pump().catch(error=>{
      const e=error instanceof Error?error:new Error(String(error))
      for (const entry of [...this.waiting]) this.drop(entry,e)
    }).finally(()=>{
      this.pumping=false
      if(this.closed)return
      if(this.pending){ this.pending=false;this.wake() }
      else if(this.waiting.length){
        this.timer=setTimeout(()=>this.wake(),this.options.intervalMs??1800)
        this.timer.unref?.()
      }
    })
  }
  private reason(e: Entry, sample: MemorySample): string {
    const active=Array.from(this.running)
    if(active.length>=(this.options.maxRunning??4))return '正在运行的本地任务较多'
    const other=active.find(a=>e.request.locks?.some(key=>a.request.locks?.includes(key)))
    if(other)return '等待'+other.job.name+'释放模型'
    const gpu=sample.gpus.find(g=>g.index===e.job.gpu)
    // Only engines launched with --offload-to-cpu may trade device memory for RAM.
    // Never shrink the request to current free VRAM while another job is using it.
    if (gpu && e.request.supportsOffload && e.request.vramMiB) {
      const target = Math.max(2400, Math.floor(gpu.total * .72))
      const shifted = Math.max(0, Math.ceil(e.request.vramMiB) - target)
      e.job.ramMiB = Math.ceil(e.request.ramMiB) + shifted
      e.job.vramMiB = Math.ceil(e.request.vramMiB) - shifted
    }
    const ram=Math.min(sample.ram.free, Math.max(this.baseline?.ram.free??0,sample.ram.free)-sum(active,'ramMiB'))
    const room=ram-reserveRam(sample.ram.total)
    if(e.job.ramMiB>room)return '可分配内存 '+Math.max(0,Math.floor(room))+' MiB，需要 '+e.job.ramMiB+' MiB'
    if(!e.job.vramMiB)return ''
    const sharing=active.filter(a=>a.job.vramMiB && (!gpu || a.job.gpu===e.job.gpu || !sample.gpus.some(g=>g.index===a.job.gpu)))
    if(!gpu || sharing.some(a=>!sample.gpus.some(g=>g.index===a.job.gpu))) {
      return sharing.length ? '无法读取显存，GPU 任务按顺序运行' : ''
    }
    if(sharing.length&&(e.request.exclusiveGpu||sharing.some(a=>a.request.exclusiveGpu)))return '等待需要独占显卡的任务'
    const base=this.baseline?.gpus.find(g=>g.index===e.job.gpu)
    const free=Math.min(gpu.free,Math.max(base?.free??0,gpu.free)-sum(sharing,'vramMiB'))
    const space=free-reserveVram(gpu.total)
    if(e.job.vramMiB>space) return 'GPU '+gpu.index+' 可分配显存 '+Math.max(0,Math.floor(space))+' MiB，需要 '+e.job.vramMiB+' MiB'
    return ''
  }
  private admit(e:Entry, sample: MemorySample):void {
    const index=this.waiting.indexOf(e)
    if(index<0)return
    if(!this.running.size)this.baseline=sample
    for(const prev of this.waiting.slice(0,index))prev.overtaken++
    this.waiting.splice(index,1)
    e.unsubscribe?.()
    e.job.started=Date.now()
    delete e.job.waitingFor
    this.running.add(e)
    this.emit()
    // Keep the reservation after an abort request until the underlying worker
    // actually settles. Release before notifying the caller.
    const finish=()=>{
      this.running.delete(e)
      if(!this.running.size)this.baseline=undefined
      this.emit()
      this.wake()
    }
    void Promise.resolve().then(()=>{
      if(e.request.signal?.aborted)throw cancelled()
      return e.run()
    }).then(result=>{finish();e.resolve(result)},err=>{finish();e.reject(err)})
  }
  private async pump(): Promise<void> {
    const sample=await this.options.sample()
    this.sample=sample
    if(this.closed)return
    let barrier=false
    for(const e of [...this.waiting]){
      if(!this.waiting.includes(e))continue
      const reason=barrier?'等待前面的任务':this.reason(e,sample)
      if(!reason){this.admit(e,sample); continue}
      if(e.job.waitingFor!==reason){
        e.job.waitingFor=reason
        try{e.request.onQueued?.(reason)}catch{/* progress is optional */}
      }
      if(!this.running.size&&!barrier){
        e.blockedAt??=Date.now()
        if(!e.reclaimed && this.options.reclaim){
          e.reclaimed=true
          try {await this.options.reclaim()} catch { /* retry from telemetry */ }
          this.pending=true
          break
        }
        if(Date.now()-e.blockedAt>=(this.options.pressureLimitMs??120000)){
          this.drop(e,new Error(e.job.name+'资源不足，'+reason+'。请释放资源或换用较小的模型'))
          continue
        }
      } else e.blockedAt=undefined
      // Let a small job bypass a busy engine, with a limit against starvation.
      if(e.overtaken>=3)barrier=true
    }
    this.emit()
  }
}
