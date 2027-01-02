import { app, shell } from 'electron'
import { execFile, spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { checkPigRequest, pigMotions, type PigRequest, type PigResult } from '../shared/pig2d'
import { presenterPlan } from '../shared/presenter'
import { findBlender } from './blenderService'
import { ffmpegEncoderList, runFfmpeg } from './ffmpeg'
import { generatedDir, isMediaReadable } from './paths'

let running = false
// Only plans created in this process can be referred to by ID. Reload saved JSON
// through the Blender UI. Never accept a path to a plan, script or .blend via MCP.
const plans = new Map<string, ReturnType<typeof presenterPlan>>()

export async function makePig2d(req: PigRequest): Promise<PigResult> {
  checkPigRequest(req)
  const root = app.isPackaged ? join(process.resourcesPath, 'pig-gp') : join(app.getAppPath(), 'resources', 'pig-gp')
  const zip = join(root, 'dashan_2d-1.3.0.zip')
  if (!existsSync(zip) || !existsSync(join(root, 'run.py'))) throw Error('找不到猪大山 2D 插件资源')
  if (req.action === 'addon') {
    shell.showItemInFolder(zip)
    return { message: '已定位插件包。可在 Blender 偏好设置的插件菜单中选择「从磁盘安装」。' }
  }
  if (running) throw Error('猪大山正在生成，请等本次完成再创建')
  if (req.voicePath && (!isMediaReadable(req.voicePath) || !existsSync(req.voicePath))) throw Error('请重新选择本机人声文件')
  const plan = req.storyId ? plans.get(req.storyId) : req.story ? presenterPlan(req.story) : undefined
  if (req.storyId && !plan) throw Error('分镜已过期，请重新生成分镜')
  if (req.action === 'plan' && !plan) throw Error('请先填写分镜台词')
  running = true
  try {
    const base = join(generatedDir(), '猪大山2D')
    mkdirSync(base, { recursive: true })
    const folder = mkdtempSync(join(base, (plan ? '讲解片' : pigMotions[req.motion]) + '-'))
    const project = join(folder, '猪大山.blend')
    const frames = join(folder, 'frames')
    const meta: Omit<PigResult,'message'> = {}
    const args = ['--background', '--factory-startup', '--disable-autoexec', '--offline-mode',
      '--python-exit-code', '1', '--python', join(root, 'run.py'), '--',
      '--out', folder, '--motion', req.motion, '--speed', String(req.speed), '--background', req.background]
    if (plan) {
      const file = join(folder, '讲解分镜.json')
      writeFileSync(file, JSON.stringify(plan,null,2), { flag: 'wx' })
      args.push('--story', file)
      const id = folder.slice(-6)
      if (plans.size >= 24) plans.delete(plans.keys().next().value!)
      plans.set(id,plan)
      Object.assign(meta,{ storyId:id, storyFile:file, frames:plan.frames, checks:plan.checks, shots:plan.shots.length, coverage:plan.coverage })
      const summary = plan.shots.length + ' 镜，' + (plan.frames / 24).toFixed(2) + ' 秒。'
      if (req.action === 'plan') {
        if (!req.voicePath) return { ...meta, message:summary + '已保存到 ' + file }
        args.push('--review')
      }
      args.push('--strength', String(req.strength ?? 1))
    }
    const exe = await findBlender()
    if (!exe) throw Error('未找到 Blender，请指定 Blender 5.3 或更高版本')
    if (req.action === 'render') args.push('--render')
    const voice = join(folder, 'voice.wav')
    if (req.voicePath) {
      await runFfmpeg(['-n', '-i', req.voicePath, '-vn', '-map', '0:a:0', '-t','601','-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le', voice])
      args.push('--voice', voice)
      if (!plan) args.push('--strength', String(req.strength ?? 1))
    }
    try {
      const run = await promisify(execFile)(exe, args, {
        windowsHide: true, timeout: (plan ? 75 : 15) * 60_000, maxBuffer: 16 * 1024 * 1024,
        env: { ...process.env, TEMP: folder, TMP: folder, TMPDIR: folder, PYTHONDONTWRITEBYTECODE: '1' }
      }).catch((e: { message: string; stdout?: string; stderr?: string }) => {
        const detail = [e.stdout, e.stderr, e.message].join(' ')
        if (detail.includes('BLENDER_53_REQUIRED') || /unknown argument.*offline-mode/i.test(detail))
          throw Error('请指定 Blender 5.3 或更高版本')
        if (detail.includes('VOICE_EXCEEDS_STORY')) throw Error('配音长于分镜，请延长分镜后再生成，避免截断句尾。')
        if (detail.includes('10 分钟内')) throw Error('请选择 10 分钟内的清晰人声')
        if (detail.includes('录音是静音')) throw Error('录音是静音，请更换音频')
        throw Error('Blender 生成失败。请检查版本和磁盘空间。' + detail.slice(-450))
      })
      if (plan) {
        const qa = JSON.parse(readFileSync(join(folder,'review.json'),'utf8')) as {
          listen: number[]; voicedShots: number; medianHz?: number; overrun?: boolean
        }
        meta.report = join(folder,'分镜与复听.txt')
        meta.listen = qa.listen
        meta.medianHz = qa.medianHz
        const warning = qa.overrun ? '人声长于分镜，请延长时长。' : ''
        if (qa.overrun) meta.checks = [...(meta.checks ?? []),warning]
        if (req.action === 'plan') return { ...meta, message: warning + '检测到 ' + qa.voicedShots + ' 镜人声。'
          + (qa.listen.length ? '建议复听第 ' + qa.listen.join('、') + ' 镜。' : '没有标记出明显的异常镜头。') + meta.report }
      }
      const count = Number(/DASHAN_READY (\d+)/.exec(run.stdout)?.[1])
      if (!count || (plan && count !== plan.frames) || !existsSync(project)) throw Error('未能生成完整猪大山工程')
      if (req.action === 'open') {
        await new Promise<void>((resolve, reject) => {
          const child = spawn(exe, ['--disable-autoexec', project, '--python', join(root, 'session.py')],
            { detached: true, stdio: 'ignore' })
          child.once('error', reject)
          child.once('spawn', () => { child.unref(); resolve() })
        })
        return { ...meta, message: '已启动 Blender，按 N 找到「猪大山 2D」。工程保存在 ' + project, project }
      }
      for (let frame = 1; frame <= count; frame++) {
        if (!existsSync(join(frames, String(frame).padStart(4, '0') + '.png'))) throw Error('渲染缺少第 ' + frame + ' 帧')
      }
      const alpha = plan ? plan.format === 'alpha' : req.background === 'ALPHA'
      const video = join(folder, '猪大山-' + (plan ? '讲解片' : pigMotions[req.motion]) + (alpha ? '.mov' : '.mp4'))
      const encoders = alpha ? '' : await ffmpegEncoderList()
      const codec = alpha ? ['-c:v', 'qtrle', '-pix_fmt', 'argb'] :
        [...(encoders.includes('libx264') ? ['-c:v', 'libx264', '-crf', '14'] :
          encoders.includes('libopenh264') ? ['-c:v', 'libopenh264', '-b:v', '14M'] :
          ['-c:v','mpeg4','-q:v','2']), '-g', '24', '-pix_fmt', 'yuv420p']
      await runFfmpeg(['-n', '-framerate', '24', '-start_number', '1', '-i', join(frames, '%04d.png'),
        ...(req.voicePath ? ['-i', voice, '-c:a', 'aac', '-b:a', '128k', '-af', 'apad', '-shortest'] : ['-an']),
        ...codec, '-movflags', '+faststart', video], undefined, { tag: 'pig2d' })
      return { ...meta, message: '已生成 ' + count + ' 帧动画。工程保存在 ' + project, project, video }
    } finally {
      // Remove only the temporary frames created inside this new folder.
      rmSync(frames, { recursive: true, force: true, maxRetries: 2 })
    }
  } finally {
    running = false
  }
}
