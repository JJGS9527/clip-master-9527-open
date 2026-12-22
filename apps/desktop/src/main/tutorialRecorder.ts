import { BrowserWindow, desktopCapturer, screen, type WebContents } from 'electron'
import { existsSync, statSync } from 'node:fs'
import { open, rename, unlink, type FileHandle } from 'node:fs/promises'
import { basename, dirname, extname, join } from 'node:path'
import { pickProxyEncoder } from './encoderProbe'
import { runFfmpeg, runFfprobeJson } from './ffmpeg'
import { labelWebContents, mainCount, mainError, mainLog } from './fileLog'
import { registerMediaFiles } from './paths'
import { assetDir } from './storage'

/**
 * 「教程（实验）」录屏的主进程一侧：
 *
 * - 找录制源（本窗口 = 主窗口自己的 media source id；屏幕 = 主窗口所在的那块屏）；
 * - 录制期间每 16 毫秒把鼠标位置换成「录制画面里的比例坐标」推给渲染进程（跟随放大靠它）。
 *   渲染进程自己的 pointer 事件只在鼠标压在窗口上时有，录屏幕时窗口外面也要跟；
 * - 浮动控制条：一个很小的置顶窗口（暂停 / 停止 / 取消 + 计时），不在主窗口里，所以录「本窗口」时录不进去；
 *   录「屏幕」时开了 setContentProtection，Windows 10 2004 以后截屏截不到它；
 * - 录好的数据分块写盘（MediaRecorder 每秒一块），结束时用 ffmpeg 原样拷贝重封装一遍
 *   （MediaRecorder 出的 WebM 没有时长和索引，不重封装的话拖不动进度条）；
 * - 勾了「另存一份 MP4」时，成片再转一份 H.264 MP4（WebM 照样留着，见 convertTutorialToMp4）。
 *
 * 产物放资产目录的「教程录屏」：这是用户做出来的东西，不能跟着清缓存一起没了。
 */

export type TutorialSource = 'window' | 'screen'

export type TutorialPrepareResult = { ok: boolean; sourceId: string; message: string }

/** 推给渲染进程的鼠标：x / y 是录制画面里的比例坐标（本窗口 = 内容区，屏幕 = 整块屏）；frame / content 是窗口外框和内容区的大小（DIP） */
export type TutorialCursor = {
  x: number
  y: number
  inside: boolean
  frameW: number
  frameH: number
  contentW: number
  contentH: number
}

/** 渲染进程报给浮动条的状态 */
export type TutorialBarState = { phase: 'countdown' | 'recording' | 'paused' | 'saving'; elapsedMs: number; countdown?: number }

type FileSession = { handle: FileHandle; tmp: string; dir: string; stem: string; bytes: number }

const files = new Map<string, FileSession>()
let feed: { timer: NodeJS.Timeout; target: WebContents; last: string } | null = null
let bar: BrowserWindow | null = null
let barOwner: WebContents | null = null
let seq = 0

function safeStem(name: string): string {
  return name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/[. ]+$/g, '').slice(0, 80) || '教程录屏'
}

function freePath(dir: string, stem: string, ext: string): string {
  let target = join(dir, `${stem}${ext}`)
  for (let i = 2; existsSync(target) && i < 1000; i += 1) target = join(dir, `${stem}-${i}${ext}`)
  return target
}

/** 录制源 + 开始推鼠标 + 打开浮动条 */
export async function prepareTutorial(sender: WebContents, source: TutorialSource): Promise<TutorialPrepareResult> {
  const win = BrowserWindow.fromWebContents(sender)
  if (!win) return { ok: false, sourceId: '', message: '找不到主窗口' }
  let sourceId = ''
  try {
    if (source === 'window') sourceId = win.getMediaSourceId()
    else {
      const display = screen.getDisplayMatching(win.getBounds())
      const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } })
      sourceId = (sources.find((item) => item.display_id === String(display.id)) ?? sources[0])?.id ?? ''
    }
  } catch (error) {
    mainError('tutorial', '拿不到录制源', error, { source })
    return { ok: false, sourceId: '', message: `拿不到录制源：${error instanceof Error ? error.message : String(error)}` }
  }
  if (!sourceId) return { ok: false, sourceId: '', message: '没找到可以录的屏幕 / 窗口' }
  startCursorFeed(win, sender, source)
  openBar(win, sender)
  mainCount('tutorial.prepare')
  mainLog('tutorial', 'info', '录制准备好了', { source, sourceId })
  return { ok: true, sourceId, message: '' }
}

function startCursorFeed(win: BrowserWindow, target: WebContents, source: TutorialSource): void {
  stopCursorFeed()
  let beat = 0
  const tick = (): void => {
    if (win.isDestroyed() || target.isDestroyed()) {
      stopCursorFeed()
      return
    }
    const p = screen.getCursorScreenPoint()
    const frame = win.getBounds()
    const content = win.getContentBounds()
    const area = source === 'window' ? content : screen.getDisplayMatching(frame).bounds
    const x = (p.x - area.x) / Math.max(1, area.width)
    const y = (p.y - area.y) / Math.max(1, area.height)
    const msg: TutorialCursor = {
      x,
      y,
      inside: x >= 0 && x <= 1 && y >= 0 && y <= 1,
      frameW: frame.width,
      frameH: frame.height,
      contentW: content.width,
      contentH: content.height
    }
    const key = `${p.x},${p.y},${frame.width},${frame.height},${content.width},${content.height}`
    beat += 1
    // 鼠标不动就半秒补一次（窗口大小可能变了）
    if (feed && key === feed.last && beat % 30) return
    if (feed) feed.last = key
    target.send('tutorial:cursor', msg)
  }
  feed = { timer: setInterval(tick, 16), target, last: '' }
}

function stopCursorFeed(): void {
  if (feed) clearInterval(feed.timer)
  feed = null
}

// ── 浮动控制条 ─────────────────────────────────────────────────────

const BAR_HTML = `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<style>
html,body{margin:0;height:100%;background:#1b1b1f;color:#eee;font:13px "Microsoft YaHei UI","PingFang SC",sans-serif;overflow:hidden;user-select:none}
.bar{display:flex;align-items:center;gap:8px;height:100%;padding:0 10px;box-sizing:border-box;border:1px solid #3a3a42;border-radius:8px;-webkit-app-region:drag}
.dot{width:10px;height:10px;border-radius:50%;background:#ef4444;box-shadow:0 0 6px #ef4444}
.dot.paused{background:#f59e0b;box-shadow:none}
.dot.saving{background:#3b82f6;box-shadow:none}
.time{font-variant-numeric:tabular-nums;min-width:64px}
.label{color:#aaa;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
button{-webkit-app-region:no-drag;background:#2c2c33;color:#eee;border:1px solid #44444d;border-radius:6px;padding:4px 10px;font:inherit;cursor:pointer}
button:hover{background:#3a3a44}
button.stop{background:#b91c1c;border-color:#dc2626}
button.stop:hover{background:#dc2626}
button[disabled]{opacity:.45;cursor:default}
</style></head><body><div class="bar">
<span class="dot" id="dot"></span><span class="time" id="time">准备中</span><span class="label" id="label">教程录屏</span>
<button id="pause" title="暂停 / 继续">暂停</button><button class="stop" id="stop" title="停止并保存到素材库">停止</button><button id="cancel" title="不要这一段（不保存）">取消</button>
</div><script>
var n=0;function send(c){n+=1;document.title='kb:'+c+':'+n}
var paused=false;
document.getElementById('pause').onclick=function(){send(paused?'resume':'pause')};
document.getElementById('stop').onclick=function(){send('stop')};
document.getElementById('cancel').onclick=function(){send('cancel')};
function fmt(ms){var s=Math.floor(ms/1000);var m=Math.floor(s/60);s=s%60;return (m<10?'0':'')+m+':'+(s<10?'0':'')+s}
window.setState=function(st){
 var dot=document.getElementById('dot'),time=document.getElementById('time'),label=document.getElementById('label'),pb=document.getElementById('pause');
 paused=st.phase==='paused';
 dot.className='dot'+(paused?' paused':st.phase==='saving'?' saving':'');
 pb.textContent=paused?'继续':'暂停';
 var busy=st.phase==='countdown'||st.phase==='saving';
 pb.disabled=busy;document.getElementById('stop').disabled=st.phase==='saving';document.getElementById('cancel').disabled=st.phase==='saving';
 if(st.phase==='countdown'){time.textContent=String(st.countdown||'');label.textContent='马上开始录…';}
 else if(st.phase==='saving'){time.textContent=fmt(st.elapsedMs);label.textContent='正在保存…';}
 else{time.textContent=fmt(st.elapsedMs);label.textContent=paused?'已暂停':'正在录制';}
};
</script></body></html>`

function openBar(owner: BrowserWindow, target: WebContents): void {
  closeBar()
  const area = screen.getDisplayMatching(owner.getBounds()).workArea
  const width = 360
  const height = 46
  const win = new BrowserWindow({
    width,
    height,
    x: Math.round(area.x + (area.width - width) / 2),
    y: area.y + 10,
    frame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    backgroundColor: '#1b1b1f',
    title: '教程录屏',
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, devTools: false }
  })
  labelWebContents(win.webContents, '教程录屏控制条')
  // 录屏幕时别把自己录进去（Windows 10 2004 以后有效；更老的系统上会是一块黑）
  win.setContentProtection(true)
  win.setAlwaysOnTop(true, 'screen-saver')
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event) => event.preventDefault())
  // 控制条的按钮改页面标题（kb:命令:序号），这里转给主窗口
  win.webContents.on('page-title-updated', (event, title) => {
    event.preventDefault()
    const m = /^kb:(pause|resume|stop|cancel):\d+$/.exec(title)
    if (m && !target.isDestroyed()) target.send('tutorial:command', m[1])
  })
  win.once('ready-to-show', () => win.showInactive())
  win.on('closed', () => {
    if (bar === win) {
      bar = null
      barOwner = null
    }
  })
  void win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(BAR_HTML)}`)
  bar = win
  barOwner = target
}

export function updateTutorialBar(state: TutorialBarState): void {
  if (!bar || bar.isDestroyed()) return
  const payload = JSON.stringify({
    phase: state.phase,
    elapsedMs: Math.max(0, Number(state.elapsedMs) || 0),
    countdown: Number(state.countdown) || 0
  })
  void bar.webContents.executeJavaScript(`window.setState && window.setState(${payload})`).catch(() => undefined)
}

function closeBar(): void {
  if (bar && !bar.isDestroyed()) bar.close()
  bar = null
  barOwner = null
}

/** 录完 / 取消：停掉鼠标推送、关掉浮动条 */
export function endTutorial(): void {
  stopCursorFeed()
  closeBar()
}

// ── 写文件 ─────────────────────────────────────────────────────────

export async function beginTutorialFile(stem: string): Promise<{ ok: boolean; id: string; message: string }> {
  try {
    const dir = assetDir('tutorial')
    const clean = safeStem(stem)
    seq += 1
    const id = `tut-${Date.now().toString(36)}-${seq}`
    const tmp = freePath(dir, `${clean}.录制中`, '.webm')
    const handle = await open(tmp, 'w')
    files.set(id, { handle, tmp, dir, stem: clean, bytes: 0 })
    mainLog('tutorial', 'info', '开始写录屏文件', { id, tmp })
    return { ok: true, id, message: '' }
  } catch (error) {
    mainError('tutorial', '录屏文件建不出来', error, { stem })
    return { ok: false, id: '', message: `录屏文件建不出来：${error instanceof Error ? error.message : String(error)}` }
  }
}

export async function writeTutorialChunk(id: string, data: Uint8Array): Promise<boolean> {
  const f = files.get(id)
  if (!f || !(data instanceof Uint8Array) || !data.byteLength) return false
  await f.handle.write(data)
  f.bytes += data.byteLength
  return true
}

/** 收尾：关文件 → ffmpeg 原样拷贝重封装（补上时长和索引）→ 登记成可读的素材文件 */
export async function finishTutorialFile(id: string): Promise<{ ok: boolean; path: string; message: string }> {
  const f = files.get(id)
  if (!f) return { ok: false, path: '', message: '没有这一段录屏（可能已经保存过了）' }
  files.delete(id)
  await f.handle.close().catch(() => undefined)
  if (f.bytes < 1024) {
    await unlink(f.tmp).catch(() => undefined)
    return { ok: false, path: '', message: '录到的数据太少（不到 1 KB），没有保存' }
  }
  const target = freePath(f.dir, f.stem, '.webm')
  let remuxed = false
  try {
    // Chromium 的 MediaRecorder 录 VP9 会给视频流挂 alpha_mode=1（画布明明是不透明的）：导入时会被当成透明视频（抠像层），
    // 素材位不收、拖进别的工程也按透明处理。录屏不会有透明通道，重封装时改成 0
    await runFfmpeg(['-y', '-v', 'error', '-fflags', '+genpts', '-i', f.tmp, '-map', '0', '-c', 'copy', '-metadata:s:v', 'alpha_mode=0', target], undefined, { tag: 'tutorial.remux' })
    remuxed = existsSync(target) && statSync(target).size > 1024
  } catch (error) {
    mainLog('tutorial', 'warn', '重封装没成，保留原始录制文件', { detail: error instanceof Error ? error.message.slice(0, 300) : String(error) })
  }
  try {
    if (remuxed) await unlink(f.tmp).catch(() => undefined)
    else {
      await unlink(target).catch(() => undefined)
      await rename(f.tmp, target)
    }
  } catch (error) {
    mainError('tutorial', '录屏文件改名失败', error, { tmp: f.tmp, target })
    return { ok: false, path: f.tmp, message: '录屏文件改名失败（数据还在「录制中」那个文件里）' }
  }
  registerMediaFiles([target])
  mainCount('tutorial.saved')
  mainLog('tutorial', 'info', '录屏已保存', { target, bytes: f.bytes, remuxed })
  return { ok: true, path: target, message: remuxed ? '' : '没能重封装（拖进度条可能不准），原始录制文件照样能用' }
}

/**
 * 另存一份 MP4（H.264 + AAC），给要发到别处、播放器不认 WebM 的时候用；WebM 原样留着。
 *
 * 编码器沿用代理探测的结论（真编过几帧、确认在这台机器上能打开的那个：NVENC → QSV → AMF → MediaFoundation → OpenH264），
 * 画质按成片给（界面录像字多，码率压低了字会糊）。探测下来只有 VP8 能用（没有任何 H.264 编码器）就转不了。
 * 帧率固定成录制时的帧率（MediaRecorder 出来的是可变帧率，有的平台 / 播放器不认）。
 */
export async function convertTutorialToMp4(path: string, fps: number, cuts?: [number, number, number][]): Promise<{ ok: boolean; path: string; message: string; codec?: string }> {
  if (!path || !existsSync(path)) return { ok: false, path: '', message: '录像文件不在了' }
  const rate = Math.round(Math.min(120, Math.max(1, Number(fps) || 30)))
  // 无声操作录像按动作取样。先按源时间筛帧，再映射到目标帧号，最后一次性转码。
  // 只接受有限的数字三元组，不从渲染进程接收滤镜表达式。
  let montage: string[] | null = null
  if (cuts !== undefined) {
    const fail = { ok: false, path: '', message: '请检查操作录像的选段和帧数' }
    if (!Array.isArray(cuts) || !cuts.length || cuts.length > 32) return fail
    const keep: string[] = []
    let prev = 0, total = 0, map = '0'
    for (const cut of cuts) {
      if (!Array.isArray(cut) || cut.length !== 3 || !cut.every(Number.isFinite)) return fail
      const [a, b, n] = cut
      if (a < prev || b <= a || b > 3600 || !Number.isInteger(n) || n < 1 || total + n > 300 * rate) return fail
      keep.push(`gte(t,${a})*lt(t,${b})`)
      map = `if(gte(T,${a}),(${total}+(T-${a})*${(n / (b - a)).toFixed(7)})/${rate}/TB,${map})`
      prev = b
      total += n
    }
    montage = ['-an', '-vf', `setpts=PTS-STARTPTS,select='${keep.join('+')}',setpts='${map}',fps=${rate}:start_time=0,tpad=stop_mode=clone:stop_duration=1,trim=end_frame=${total}`]
  }
  const probe = await runFfprobeJson(path).catch(() => null) as { streams?: { width?: number; height?: number }[] } | null
  const video = probe?.streams?.find(s => s.width && s.height)
  const profile = await pickProxyEncoder(video?.height || 1080)
  const g = ['-g', String(rate * 2)]
  const bitrate = String(Math.round(Math.min(96e6, Math.max(4e6, (video?.width || 1920) * (video?.height || 1080) * rate * 0.23))))
  let codec = ''
  let args: string[] = []
  let pixFmt = 'yuv420p'
  switch (profile?.codec) {
    case 'h264_nvenc':
      codec = 'h264_nvenc'
      args = ['-preset', 'p5', '-tune', 'hq', '-rc', 'vbr', '-cq', montage ? '15' : '17', '-b:v', '0', '-profile:v', 'high', ...g]
      break
    case 'h264_qsv':
      codec = 'h264_qsv'
      args = ['-preset', 'medium', '-global_quality', '18', ...g]
      pixFmt = 'nv12'
      break
    case 'h264_amf':
      codec = 'h264_amf'
      args = ['-quality', 'quality', '-rc', 'cqp', '-qp_i', '16', '-qp_p', '18', ...g]
      break
    case 'h264_mf':
      codec = 'h264_mf'
      args = ['-b:v', bitrate, ...g]
      pixFmt = 'nv12'
      break
    case 'libx264':
      codec = 'libx264'
      args = ['-preset', 'medium', '-crf', '17', ...g]
      break
    case 'libopenh264':
      codec = 'libopenh264'
      args = ['-b:v', bitrate, '-profile:v', 'constrained_baseline', ...g]
      break
    default:
      return { ok: false, path: '', message: '这台机器上没有能用的 H.264 编码器（显卡驱动太旧、FFmpeg 也没带软件编码器），只能留 WebM' }
  }
  const dir = dirname(path)
  const target = freePath(dir, basename(path, extname(path)), '.mp4')
  // 先写到「转码中」这个名字，转完再改名：转到一半的 MP4（索引在最后才写）打不开，别让人在文件夹里先看到它
  const part = freePath(dir, `${basename(target, '.mp4')}.转码中`, '.mp4')
  try {
    await runFfmpeg(
      [
        '-y',
        '-v',
        'error',
        '-i',
        path,
        '-map',
        '0:v:0',
        ...(montage ?? ['-map', '0:a:0?']),
        '-c:v',
        codec,
        ...args,
        '-pix_fmt',
        pixFmt,
        '-fps_mode',
        'cfr',
        '-r',
        String(rate),
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-movflags',
        '+faststart',
        part
      ],
      undefined,
      { tag: 'tutorial.mp4', codec }
    )
  } catch (error) {
    await unlink(part).catch(() => undefined)
    mainError('tutorial', '转 MP4 失败', error, { path, codec })
    return { ok: false, path: '', message: `转 MP4 没成（${codec}）：${error instanceof Error ? error.message.slice(0, 160) : String(error)}` }
  }
  if (!existsSync(part) || statSync(part).size < 1024) {
    await unlink(part).catch(() => undefined)
    return { ok: false, path: '', message: `转 MP4 没成（${codec} 没写出东西）` }
  }
  try {
    await rename(part, target)
  } catch (error) {
    mainError('tutorial', 'MP4 改名失败', error, { part, target })
    return { ok: false, path: '', message: 'MP4 转好了但改名失败（文件名带「转码中」的那个就是）' }
  }
  registerMediaFiles([target])
  mainCount('tutorial.mp4')
  mainLog('tutorial', 'info', '另存了一份 MP4', { target, codec, fps: rate })
  return { ok: true, path: target, message: '', codec }
}

export async function cancelTutorialFile(id: string): Promise<boolean> {
  const f = files.get(id)
  if (!f) return false
  files.delete(id)
  await f.handle.close().catch(() => undefined)
  await unlink(f.tmp).catch(() => undefined)
  mainLog('tutorial', 'info', '取消了这一段录屏', { id })
  return true
}

/** 退出程序前：还开着的文件关掉（数据留在「录制中」文件里，不丢） */
export function closeAllTutorialFiles(): void {
  endTutorial()
  for (const f of files.values()) void f.handle.close().catch(() => undefined)
  files.clear()
}

/** 主窗口没了（重载 / 关闭）时控制条别留在桌面上 */
export function tutorialOwnerGone(contents: WebContents): void {
  if (barOwner === contents || feed?.target === contents) endTutorial()
}
