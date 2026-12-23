'use strict'

const byId = id => document.getElementById(id)
const film = byId('film')
const chapters = [...document.querySelectorAll('#chapters button')]
const chapterParam = new URLSearchParams(location.search).get('t')
const currentTime = Number(chapterParam)
const reportError = () => { byId('videoError').hidden = false }

// Only scroll the chapter strip on narrow screens. Leave the page and video in place.
function revealChapter() {
  const strip = byId('chapters')
  const active = strip.querySelector('[aria-current]')
  if (!active || strip.scrollWidth <= strip.clientWidth) return
  const item = active.getBoundingClientRect()
  const view = strip.getBoundingClientRect()
  if (item.left < view.left || item.right > view.right) strip.scrollLeft += item.left - view.left
}
window.addEventListener('resize', revealChapter)
function highlight() {
  let at = 0
  for (let i = 0; i < chapters.length; i++) {
    if (film.currentTime + .0001 >= Number(chapters[i].dataset.t)) at = i
  }
  if (chapters[at].hasAttribute('aria-current')) return
  chapters.forEach((el, i) => {
    if (i === at) el.setAttribute('aria-current', 'true')
    else el.removeAttribute('aria-current')
  })
  revealChapter()
}
function jump(time, play) {
  if (!Number.isFinite(time) || time < 0 || time >= (Number.isFinite(film.duration) ? film.duration : 626.875)) return
  film.currentTime = time
  if (play) film.play().catch(err => {
    if (err.name !== 'AbortError' && err.name !== 'NotAllowedError') reportError()
  })
  highlight()
}
chapters.forEach(el => el.addEventListener('click', () => {
  jump(+el.dataset.t, true)
  if (location.protocol !== 'file:') {
    const url = new URL(location.href)
    url.searchParams.set('t', el.dataset.t)
    url.hash = ''
    history.replaceState(null, '', url)
  }
}))
film.addEventListener('error', reportError)
film.querySelector('source').addEventListener('error', reportError)
film.addEventListener('timeupdate', highlight)
film.addEventListener('seeked', highlight)
// A shared tour link should still open on the tutorial below the new film.
if (chapterParam && !location.hash && chapters.some(el => Number(el.dataset.t) === currentTime)) {
  byId('tour').scrollIntoView({block: 'start'})
}
if (currentTime > 0) {
  if (film.readyState >= 1) jump(currentTime, false)
  else film.addEventListener('loadedmetadata', () => jump(currentTime, false), { once: true })
}
highlight()

const views = {
  editor: ['guide.md#timeline', '把海岸、暮色和夜空排成一条故事线，在上下轨添加片名、转场、配音和音乐。'],
  source: ['guide.md#source', '只看选中的原片。找浪花翻白的一帧，设置入点和出点，再送上时间轴。'],
  curve: ['guide.md#keyframecurve', '先定下运动的起点和终点，再用曲线控制加速和减速。看标题落稳的那一刻。'],
  scope: ['guide.md#scope', '同时观察海面的高光和海岸的暗部。直方图与波形帮助判断是否有层次损失。'],
  tts: ['reference/voice.md', '挑选模型和音色，试听同一句话。生成后再调整入点和音乐音量。引擎与模型需另配。'],
  subtitles: ['guide.md#subtitles', '选择字幕轨，调整分句、重点词与动画。看看歌词或解说与画面切点是否相撞。'],
  music: ['guide.md#music', '选择引擎，设置风格、歌词和输出。实际生成需本地模型或服务配置。介绍片配乐另行授权。'],
  design: ['guide.md#motiondesign', '在设计窗口调整可编辑的动效结构和参数，在预览区看变化，再放回时间线。'],
  hand: ['guide.md#handanim', '分帧画出小船，检查相邻帧的运动，再交回主时间线。这个工作区受实验开关控制。'],
  depth: ['experiments.md', '把海岸画面放进三维场景，在视口里设相机运动，右侧检查最终取景。'],
  canvas: ['guide.md#canvas', '用节点组织参考图和后续创作步骤。画面展示连接方式，在线生成依赖单独配置的服务。'],
  export: ['guide.md#export', '确认交付区间、分辨率、帧率和输出位置。导完再检查首尾帧、转场与声画同步。'],
  labs: ['experiments.md', '了解每个开关控制的入口和依赖。账号管理、水果助手、鼠标键盘操控需要手动开启。']
}
const faceDescriptions = [
  '',
  '03.5 秒　看鼻翼、眼下和脸侧的明暗，比较磨皮、美白、红润、瘦脸和大眼。',
  '06.0 秒　沿着唇线和脸颊找彩妆边缘，观察腮红和口红的覆盖范围。',
  '08.5 秒　对齐瞳孔和嘴角。大眼大嘴会改变眼睛比例、嘴宽和嘴高。',
  '11.0 秒　比较左右嘴角的高度。换成说话视频时，也要检查张口和转头的帧。',
  '13.5 秒　看整张脸的纵向比例。留意发际线、下巴和背景边缘。'
]

function choose(id, onChange) {
  const buttons = [...byId(id).querySelectorAll('button')]
  for (const button of buttons) {
    button.setAttribute('aria-pressed', String(button === buttons[0]))
    button.addEventListener('click', () => {
      buttons.forEach(b => b.setAttribute('aria-pressed', String(b === button)))
      onChange(button.dataset, button.textContent)
    })
  }
}
choose('shots', ({ shot }, title) => {
  byId('shot').src = byId('zoom').href = 'media/' + shot + '.webp'
  byId('shot').alt = title + '窗口实际界面'
  byId('shotName').textContent = title
  byId('shotInfo').textContent = views[shot][1]
  byId('shotDoc').href = 'https://github.com/JJGS9527/clip-master-9527-open/blob/main/docs/' + views[shot][0]
})
choose('looks', ({ face }, title) => {
  byId('after').src = 'media/face-' + face + '.jpg'
  byId('after').alt = '数字人肖像 · ' + title
  byId('faceTag').textContent = title
  byId('faceInfo').textContent = faceDescriptions[face]
})
byId('wipe').addEventListener('input', event => {
  byId('photo').style.setProperty('--split', event.target.value + '%')
})
