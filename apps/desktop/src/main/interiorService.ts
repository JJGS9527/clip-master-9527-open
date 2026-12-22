import { app } from 'electron'
import { randomUUID } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { extname, isAbsolute, join } from 'node:path'
import type { ChildProcess } from 'node:child_process'
import { findBlender } from './blenderService'
import { generatedDir, registerMediaRoot } from './paths'
import { ffmpegEncoderList, runFfmpeg } from './ffmpeg'
import { killTree, runLogged } from './runLog'

type Data = Record<string, unknown>
type Task = { child?: ChildProcess; stopped: boolean }
const jobs = new Map<string, Task>()

export function cancelInterior(id: string): boolean {
  const job = jobs.get(id)
  if (!job) return false
  job.stopped = true
  if (job.child) killTree(job.child)
  return true
}

/** Only data crosses IPC. The runner and the extension always come from the application. */
export async function runInterior(req: Data, progress: (message: string) => void): Promise<Data> {
  const id = String(req.id || '')
  if (!id || jobs.has(id)) return { ok: false, message: '无效或重复的任务编号' }
  const job: Task = { stopped: false }
  jobs.set(id, job)
  let dir = ''
  try {
    const mode = String(req.mode)
    if (!['inspect', 'check', 'build', 'render'].includes(mode)) throw Error('请指定检查图纸、核对布局、建模或渲染')
    const addon = join(app.isPackaged ? process.resourcesPath : join(app.getAppPath(), 'resources'), 'interior', 'kb_interior')
    const read = (file: string): Data => JSON.parse(readFileSync(file, 'utf8'))
    const source = req.demo === true ? join(addon, 'example.dxf') : String(req.dxfPath || '')
    if (req.demo && req.dxfPath) throw Error('真实图纸和示例不能同时使用')
    if (!isAbsolute(source) || extname(source).toLowerCase() !== '.dxf') throw Error('请提供本地 ASCII DXF 绝对路径。DWG 请先另存为 DXF。只试示例可传 demo:true')
    const stat = statSync(source)
    if (!stat.isFile() || stat.size > 32 * 1024 ** 2) throw Error('请选择 32 MB 内的单户 DXF')
    const evening = req.evening === true
    if (evening && req.demo !== true) throw Error('傍晚回家是原创户型示例。实际图纸请在 plan.continuous 中另编路线')
    const base = req.demo === true ? read(join(addon, evening ? 'example_walk.json' : 'example.json')) : {}
    const overrides = (req.plan || {}) as Data
    if (typeof overrides !== 'object' || Array.isArray(overrides)) throw Error('plan 应为方案对象')
    if (req.demo === true && overrides.seconds !== undefined) {
      const factor = Number(overrides.seconds) / Number(base.seconds)
      if (!Number.isFinite(factor) || factor <= 0) throw Error('请检查方案时长')
      // Rescale seconds only. The path weights, focus fractions and metric distances stay fixed.
      const scale = (data: Data, keys: string[]) => {
        for (const key of keys) if (typeof data?.[key] === 'number') data[key] = Number(data[key]) * factor
      }
      scale(base, ['finish', 'walk', 'return'])
      scale(base.reveal as Data, Object.keys((base.reveal as Data) || {}))
      scale(base.intro as Data, ['reveal', 'end'])
      scale(base.pull as Data, ['start', 'duration', 'hold'])
      scale(base.curtain as Data, ['start', 'duration'])
      if (evening) {
        // The example stores distance in metres and authored actions in seconds.
        const take = base.continuous as Data
        const timed = [take.points, take.focus, take.chapters, ...Object.values(take.doors as Data), ...Object.values(take.lights as Data)]
        for (const list of timed) {
          if (Array.isArray(list)) for (const row of list) row[0] = Number((row[0] * factor).toFixed(7))
        }
      }
    }
    if (req.demo === true) {
      const automatic = overrides.needs !== undefined && overrides.furniture === undefined
      if (evening && (automatic || overrides.route || overrides.furniture || overrides.doors) && !overrides.continuous) {
        throw Error('改动示例布局或门扇时，请同时指定 plan.continuous 的新路线。使用普通巡视可取消 evening')
      }
      if (automatic) delete base.furniture
      if (automatic || overrides.furniture) {
        for (const k of ['route', 'pace', 'intro', 'pull', 'curtain', 'focusKeys', 'views', 'mounts', 'reveal']) delete base[k]
        if (automatic) delete base.ceilings
      }
      if (overrides.route) {
        delete base.pace
        delete base.focusKeys
      }
      if (overrides.windows) delete base.curtain
    }
    const plan = { ...base, ...overrides }
    if (JSON.stringify(plan).length > 200000) throw Error('方案过大')
    const blender = await findBlender()
    if (!blender) throw Error('请在 3D 合成的模型设置中指定 Blender')
    if (job.stopped) throw Error('已停止')
    dir = join(generatedDir(), '室内设计', randomUUID())
    mkdirSync(dir, { recursive: true })
    copyFileSync(source, join(dir, 'plan.dxf'))
    writeFileSync(join(dir, 'job.json'), JSON.stringify({ mode, plan }, null, 2))
    const runner = join(addon, 'run.py')
    const control = {
      cancelled: () => job.stopped,
      onChild: (child: ChildProcess) => {
        job.child = child
        if (job.stopped) killTree(child)
      }
    }
    progress('正在用 Blender 读取图纸')
    const run = await runLogged('interior', blender, ['--background', '--factory-startup', '--disable-autoexec', '--python-exit-code', '9', '-P', runner], {
      spawn: { cwd: dir, windowsHide: true, env: {
        ...process.env, PYTHONDONTWRITEBYTECODE: '1', TEMP: dir, TMP: dir, TMPDIR: dir,
        CUDA_CACHE_PATH: join(dir, 'cuda-cache'), XDG_CACHE_HOME: join(dir, 'cache'),
        BLENDER_USER_RESOURCES: join(dir, 'profile'), BLENDER_USER_CONFIG: join(dir, 'profile', 'config'),
        BLENDER_USER_SCRIPTS: join(dir, 'profile', 'scripts'), BLENDER_USER_EXTENSIONS: join(dir, 'profile', 'extensions')
      } },
      // Full Cycles walks can take hours. Keep cancellation available for the whole sequence.
      timeoutMs: mode === 'render' ? 0 : 1800000, ...control,
      onStdout: (s) => {
        const hit = /frame_(\d+)\.png/.exec(s.toString('utf8'))
        if (hit) progress('Blender 渲染到第 ' + Number(hit[1]) + ' 帧，共 ' + Math.round(Number(plan.seconds ?? 30) * Number(plan.fps ?? 24)) + ' 帧')
      }
    })
    if (job.stopped) throw Error('已停止')
    const err = join(dir, 'error.json')
    if (!run.ok || existsSync(err)) throw Error(existsSync(err) ? String(read(err).message) : run.timedOut ? 'Blender 超时' : 'Blender 未完成，请检查日志和显存')
    const result = read(join(dir, 'result.json'))
    if (mode === 'inspect' || mode === 'check') return { ok: true, mode, ...result }
    const blend = join(dir, 'interior.blend')
    if (!existsSync(blend)) throw Error('未保存 Blender 工程')
    const output: Data = { ok: true, mode, blend, plan: join(dir, 'job.json'),
      ceilingPlan: join(dir, 'ceiling.svg'), ceilingCad: join(dir, 'ceiling-灯位.dxf'), fixtureSchedule: join(dir, 'ceiling-坐标.csv'),
      ...(existsSync(join(dir, 'ceiling-孔边余量.csv')) ? { holeSchedule: join(dir, 'ceiling-孔边余量.csv') } : {}),
      finishSchedule: join(dir, '饰面色卡.csv'), modelAudit: join(dir, '模型核查.json'),
      elevationSchedule: join(dir, '立面实测.csv'), elevationAudit: join(dir, '立面实测.json'),
      fieldReview: join(dir, '现场复核.html'), fieldSchedule: join(dir, '现场复核表.csv'), ...result }
    if (mode === 'build') return output
    const video = join(dir, 'interior.mp4')
    const frames = join(dir, 'frames')
    for (let f = 1; f <= Number(result.frames); f++) {
      const frame = join(frames, 'frame_' + String(f).padStart(4, '0') + '.png')
      if (!existsSync(frame) || !statSync(frame).size) throw Error('渲染缺少第 ' + f + ' 帧，请检查工程与磁盘')
    }
    progress('正在合成俯视演示与巡视')
    const encoders = await ffmpegEncoderList().catch(() => '')
    const encode = (codec: string[]) => runFfmpeg(['-y', '-hide_banner', '-loglevel', 'error', '-xerror', '-framerate', String(result.fps), '-start_number', '1',
      '-i', join(frames, 'frame_%04d.png'), '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', ...codec,
      '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
      '-movflags', '+faststart', video],
      undefined, { tag: 'interior' }, control)
    const software = encoders.includes('libopenh264') ? ['-c:v', 'libopenh264', '-b:v', '14M']
      : encoders.includes('libx264') ? ['-c:v', 'libx264', '-crf', '16'] : ['-c:v', 'mpeg4', '-q:v', '2']
    if (encoders.includes('h264_nvenc')) {
      try {
        await encode(['-c:v', 'h264_nvenc', '-preset', 'p5', '-rc', 'vbr', '-cq', '14', '-b:v', '0'])
      } catch (e) {
        if (job.stopped) throw e
        await encode(software)
      }
    } else await encode(software)
    registerMediaRoot(dir)
    rmSync(frames, { recursive: true, force: true })
    return { ...output, video }
  } catch (err) {
    return { ok: false, message: job.stopped ? '已停止室内设计任务' : String(err instanceof Error ? err.message : err), dir }
  } finally {
    jobs.delete(id)
    if (dir && (req.mode === 'check' || req.mode === 'inspect')) rmSync(dir, { recursive: true, force: true })
  }
}
