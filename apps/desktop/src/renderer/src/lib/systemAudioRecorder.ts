/**
 * 测评录屏配声音：采集期间录电脑正在放的声音（Windows 系统声音 loopback，含剪辑软件预览、豆包的提示音，也会录进别的程序放的声音）。
 * 主进程先放行一次 getDisplayMedia（aiEval:armLoopback：整块屏 + 系统声音），这里只留声音轨，MediaRecorder 录成 Opus WebM，
 * 停止时写到测评目录；之后按录屏第 0 帧的时刻对齐合进两路录屏（aiEval:muxRecAudio）。
 * 录不上（不是 Windows、系统不给）时返回原因，测评照跑、录屏没声音。
 */
export type SystemAudioRecording = {
  /** 声音第一块数据的时刻（毫秒时间戳），对齐录屏用 */
  startedAt: () => number
  stop: (path: string) => Promise<{ ok: boolean; message: string; path?: string }>
}

export async function startSystemAudio(): Promise<SystemAudioRecording | string> {
  const armed = await window.desktop.aiEvalArmLoopback()
  if (!armed.ok) return armed.message || '录不了系统声音'
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
  } catch (error) {
    return `系统声音没录上：${error instanceof Error ? error.message : String(error)}`
  }
  for (const track of stream.getVideoTracks()) track.stop()
  const tracks = stream.getAudioTracks()
  if (!tracks.length) return '系统没给声音轨'
  const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm'
  const recorder = new MediaRecorder(new MediaStream(tracks), { mimeType: mime, audioBitsPerSecond: 128_000 })
  const chunks: Blob[] = []
  let started = Date.now()
  recorder.onstart = () => {
    started = Date.now()
  }
  recorder.ondataavailable = (event) => {
    if (event.data.size) chunks.push(event.data)
  }
  recorder.start(5000)
  return {
    startedAt: () => started,
    stop: (path) =>
      new Promise((resolve) => {
        recorder.onstop = async () => {
          for (const track of tracks) track.stop()
          try {
            const bytes = new Uint8Array(await new Blob(chunks, { type: mime }).arrayBuffer())
            const r = await window.desktop.aiEvalSaveAudio(path, bytes)
            resolve(r)
          } catch (error) {
            resolve({ ok: false, message: error instanceof Error ? error.message : String(error) })
          }
        }
        if (recorder.state === 'inactive') void recorder.onstop?.(new Event('stop'))
        else recorder.stop()
      })
  }
}
