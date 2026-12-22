import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { copyFile, mkdir, open, readFile, rename, rm, stat, statfs, writeFile } from 'node:fs/promises'
import { delimiter, isAbsolute, join, relative } from 'node:path'
import type { StudioResult } from '../../shared/speakerStudio'
import { downloadBytes, downloadTrainingPack, installedBytes } from './trainingDownload'
import { trainingPack } from './trainingPack'

type Progress = (percent: number, message: string) => void
const version = 'cpu-' + createHash('sha256').update(JSON.stringify(trainingPack)).digest('hex').slice(0, 12)
const rootDir = (lib: string) => process.env.KB_LIP_TRAIN_RUNTIME || join(lib, 'lipsync-training')
const installed = (dir: string) => existsSync(join(dir, 'ready')) && existsSync(join(dir, 'python.exe'))
const supported = process.platform === 'win32' && process.arch === 'x64'
const flags = ['-I', '-B', '-X', 'utf8', '-u']
const local = new Map<string, 'cpu' | 'cuda'>()

// Status and preview never start Python or access the network.
export function trainingEnvironment(lib: string): StudioResult['environment'] {
  const root = rootDir(lib)
  const state = local.get(root) ?? (installed(join(root, version)) ? 'installed' : supported ? 'automatic' : 'external')
  return { state, downloadBytes, installedBytes }
}

// Embedded Python's ._pth excludes both the user's site-packages and the script directory.
// Only restore the app's own training script directory. Do not add cwd or alter PATH.
export function trainingArgs(entry: string) {
  return [...flags, '-c', `import sys,os,runpy
sys.stdout.reconfigure(encoding="utf-8")
sys.argv=sys.argv[1:]
sys.path.insert(0,os.path.dirname(sys.argv[0]))
import torch
torch.set_num_threads(min(4,os.cpu_count() or 1))
runpy.run_path(sys.argv[0],run_name='__main__')`, entry]
}

const probe = `import sys,io
if sys.version_info < (3,10): raise RuntimeError('Python 3.10+')
import torch, cv2, numpy, onnx, onnxruntime as ort
from pathlib import Path
assert Path(cv2.data.haarcascades,'haarcascade_frontalface_default.xml').is_file()
buf=io.BytesIO()
torch.onnx.export(torch.nn.ReLU(),torch.zeros(1,1),buf,opset_version=17,dynamo=False)
opt=ort.SessionOptions()
opt.intra_op_num_threads=1
ort.InferenceSession(buf.getvalue(),opt,providers=['CPUExecutionProvider'])
if torch.cuda.is_available(): torch.zeros(1,device='cuda').cpu()
print('KB_CUDA' if torch.cuda.is_available() else 'KB_CPU')`

// All wheels are locked by digest. None has .data/purelib or .data/platlib entries.
const unpack = `import zipfile,sys,pathlib
target=pathlib.Path(sys.executable).parent/'packages'
done=0
for file in sys.argv[1:]:
    with zipfile.ZipFile(file) as z:
        for index,info in enumerate(z.infolist()):
            name=info.filename
            path=pathlib.PureWindowsPath(name)
            if path.anchor or '..' in path.parts or ':' in name or chr(92) in name:
                raise ValueError('Unsafe archive path')
            z.extract(info,target)
            done+=info.file_size
            if index%128==0:print(done,flush=True)
        print(done,flush=True)`

function run(exe: string, args: string[], cwd: string, signal: AbortSignal, timeout: number, onLine?: (line:string)=>void) {
  signal.throwIfAborted()
  return new Promise<string>((resolve, reject) => {
    const child = spawn(exe, args, { cwd, windowsHide: true, shell: false,
      env: { ...process.env, TEMP: cwd, TMP: cwd, TMPDIR: cwd, TORCH_HOME: join(cwd, 'torch'),
        XDG_CACHE_HOME: join(cwd, 'cache'), CUDA_CACHE_PATH: join(cwd, 'cuda') } })
    let output = '', error = '', pending = ''
    const stop = () => { child.kill() }
    const timer = setTimeout(stop, timeout)
    signal.addEventListener('abort', stop, {once:true})
    child.stdout.setEncoding('utf8').on('data', (s: string) => {
      output = (output + s).slice(-1024)
      const lines = (pending+s).split(/\r?\n/)
      pending = lines.pop() || ''
      if (onLine) lines.forEach(onLine)
    })
    child.stderr.setEncoding('utf8').on('data', s => { error = (error+s).slice(-512) })
    child.once('error', e => { error = e.message })
    child.once('close', code => {
      clearTimeout(timer)
      signal.removeEventListener('abort', stop)
      if (signal.aborted) reject(signal.reason)
      else if (code === 0) resolve(output)
      else reject(Error(error.trim().split('\n').pop()?.slice(-180) || '进程未能完成，请重试'))
    })
  })
}

async function check(exe:string, cwd:string, signal:AbortSignal) {
  const result = await run(exe, [...flags, '-c', probe], cwd, signal, 90000)
  if (result.includes('KB_CUDA')) return 'cuda'
  if (result.includes('KB_CPU')) return 'cpu'
  throw Error('Python 自检未通过')
}

function existingPython() {
  const explicit = process.env.KB_LIP_PYTHON?.trim()
  if (explicit) return explicit
  // Never open the Microsoft Store alias, search the working directory or run a shell.
  for (const dir of (process.env.PATH || '').split(delimiter)) {
    if (!isAbsolute(dir) || /[\\/]WindowsApps(?:[\\/]|$)/i.test(dir)) continue
    const file = join(dir, process.platform === 'win32' ? 'python.exe' : 'python3')
    if (existsSync(file)) return file
  }
  return ''
}

// The archives and partial download state are shared by all app windows for this user.
async function acquire(root: string) {
  const file = join(root, 'setup.lock')
  try {
    const pid = Number(await readFile(file, 'utf8'))
    if (Number.isSafeInteger(pid) && pid > 0) {
      process.kill(pid, 0)
      throw Error('已有窗口正在准备训练环境，请稍后重试')
    }
    // A crash between open('wx') and writing the pid must not lock out future installs.
    if (Date.now() - (await stat(file)).mtimeMs < 30000) throw Error('训练环境正在初始化，请稍后重试')
    await rm(file, {force:true})
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code
    if (code === 'ESRCH') await rm(file, {force:true})
    else if (code !== 'ENOENT') throw err
  }
  const lock = await open(file, 'wx')
  try { await lock.writeFile(String(process.pid)) } finally { await lock.close() }
  return () => rm(file, {force:true})
}

export async function prepareTraining(lib:string, temp:string, signal:AbortSignal, report:Progress) {
  const root = rootDir(lib), dir = join(root, version)
  const managed = join(dir, 'python.exe')
  const force = process.env.KB_LIP_FORCE_MANAGED === '1'
  local.delete(root)
  report(1, '检查本机训练环境')
  const candidate = !force && (!installed(dir) || process.env.KB_LIP_PYTHON) ? existingPython() : ''
  if (candidate) {
    try {
      const device = await check(candidate, temp, signal)
      local.set(root, device)
      return candidate
    } catch { signal.throwIfAborted() }
  }
  if (!supported) throw Error('自动配置支持 Windows x64，当前系统需要兼容的 Python 和 PyTorch。')
  let repair = false
  if (installed(dir)) {
    try {
      await check(managed, temp, signal)
      return managed
    } catch { signal.throwIfAborted(); repair = true }
  }

  await mkdir(root, { recursive: true })
  const unlock = await acquire(root)
  const archives = join(root, 'archives'), stage = join(root, version + '.installing')
  const cleanup = (path:string) => rm(path, {recursive:true, force:true, maxRetries:3, retryDelay:300})
  try {
    if (!repair && installed(dir)) return managed
    await cleanup(stage)
    signal.throwIfAborted()
    const disk = await statfs(root)
    if (disk.bavail * disk.bsize < installedBytes + downloadBytes + 128 * 1024 * 1024)
      throw Error('训练环境可用空间不足，请腾出至少 1.1 GB 后重试。训练素材另需临时空间。')
    await downloadTrainingPack(archives, signal, (bytes, name) => {
      report(2 + Math.floor(58 * bytes / downloadBytes),
        (repair ? '修复环境 · ' : '') + '下载 ' + name + '  ' + (bytes/1e6).toFixed(1) + ' / ' + Math.round(downloadBytes/1e6) + ' MB')
    })
    signal.throwIfAborted()
    report(61, '校验完成，正在配置独立 Python')
    await mkdir(stage)
    const [python, ...wheels] = trainingPack
    const tar = join(process.env.SystemRoot || '', 'System32', 'tar.exe')
    if (!isAbsolute(tar) || !existsSync(tar)) throw Error('找不到系统解压工具 tar.exe，请更新 Windows 后重试')
    await run(tar, ['-xf', python.name, '-C', relative(archives, stage)], archives, signal, 120000)
    await writeFile(join(stage, 'python313._pth'), 'python313.zip\n.\npackages\n')
    // The app ships these app-local MSVC runtimes next to its audio engine.
    for (const name of ['msvcp140.dll', 'msvcp140_1.dll', 'msvcp140_codecvt_ids.dll']) {
      const source = join(lib, 'audio.cpp-dev', 'build', 'bin', name)
      if (existsSync(source)) await copyFile(source, join(stage, name))
    }
    const exe = join(stage, 'python.exe')
    report(63, '正在解压 PyTorch 和训练依赖')
    await run(exe, [...flags, '-c', unpack, ...wheels.map(w => w.name)], archives, signal, 1200000, line => {
      if (/^\d+$/.test(line)) report(63 + Math.floor(32 * Number(line) / (installedBytes - python.unpacked)), '正在解压 PyTorch 和训练依赖')
    })
    report(96, '验证 PyTorch 和 ONNX 导出')
    try {
      await check(exe, temp, signal)
    } catch (e) {
      signal.throwIfAborted()
      throw Error('训练环境验证失败。请重试，已校验的下载会保留。' + (e instanceof Error ? e.message : ''))
    }
    signal.throwIfAborted()
    await writeFile(join(stage, 'ready'), version)
    if (existsSync(dir)) await cleanup(dir)
    await rename(stage, dir)
    await cleanup(archives).catch(() => {})
    return managed
  } finally {
    await cleanup(stage).catch(() => {})
    await unlock()
  }
}
