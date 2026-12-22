export async function output() {
  const id = await window.desktop.aiLiveSession()
  const bus = new BroadcastChannel('program-' + id)
  const canvas = document.createElement('canvas')
  canvas.id = 'program'
  canvas.width = 1080
  canvas.height = 1920
  document.body.appendChild(canvas)
  const g = canvas.getContext('2d', { alpha: false })!
  let last = performance.now()
  const hello = () => bus.postMessage('open')
  bus.onmessage = ({ data }) => {
    if (data === 'clear') {
      g.clearRect(0, 0, 1080, 1920)
    } else if (data instanceof ImageBitmap) {
      last = performance.now()
      if (canvas.width !== data.width) {
        canvas.width = data.width
        canvas.height = data.height
      }
      g.drawImage(data, 0, 0)
      data.close()
      bus.postMessage('ack')
    }
  }
  hello()
  window.setInterval(() => {
    if (performance.now() - last > 5500) {
      g.clearRect(0, 0, 1080, 1920)
      hello()
    }
  }, 750)
  window.addEventListener(
    'pagehide',
    () => {
      bus.postMessage('closed')
      bus.close()
    },
    { once: true }
  )
}
if (new URLSearchParams(location.search).has('output')) {
  void output()
} else {
  document.title = 'AI 剪辑直播 · 导播台'
  void import('./Studio').then(({ mount }) => mount())
}
