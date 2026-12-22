const load = (name) => {
  const img = new Image()
  img.src = 'kb-mg://lib/mg/kit/paperhost/' + name + '.png'
  return img.decode().then(() => img)
}

export async function mountPaperHost(canvas, params) {
  const [host, eyes, blink, nose, rest, round, open, parted, narrow, pursed, neutral] = await Promise.all(
    ['host', 'eyes', 'blink', 'nose', 'rest', 'round', 'open', 'parted', 'narrow', 'pursed', 'neutral'].map(load)
  )
  const W = canvas.width = Math.round(innerWidth * 1080 / Math.min(innerWidth, innerHeight))
  const H = canvas.height = Math.round(innerHeight * 1080 / Math.min(innerWidth, innerHeight))
  const g = canvas.getContext('2d')
  const portrait = W < H
  const theme = params.theme || {}
  const clamp = (v, lo, hi, fallback) => Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback
  const color = (v, fallback) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : fallback
  const background = color(theme.paper, '#f7eddb')
  const ink = color(theme.ink, '#2e2921')
  const accent = color(theme.accent, '#12658d')
  const size = clamp(theme.hostScale, 0.75, 1.12, 1)
  const scale = clamp(theme.textScale, 0.8, 1.15, 1)
  const gap = clamp(theme.gap, 0.015, 0.055, 0.025) * Math.min(W, H)
  const blinkEvery = clamp(theme.blinkEvery, 1.5, 10, 3.9)
  const hw = Math.min(W * (portrait ? 0.8 : 0.36), H * (portrait ? 0.4 : 0.73)) * size
  const hh = hw * host.height / host.width
  const hx = (W - hw) / 2
  const hy = H * (portrait ? .48 : .45) - hh / 2
  const cueWidth = W * (portrait ? .86 : .56)
  const cueBox = { x: (W-cueWidth)/2, w: cueWidth, y: hy + hh + gap, h: Math.min(W*.105,H*.091) }
  const upper = H * (portrait ? .05 : .10)
  const margin = Math.min(W,H) * .058
  // Two distinct horizontal bands follow the measured outer silhouette of the blue hat
  // and neck. Each test spans the entire content box height, including the widest pixel row.
  function contour(y, h, bounds) {
    const rows = bounds.slice(Math.max(0, Math.floor((y-hy)/hh*120)), Math.min(120, Math.ceil((y+h-hy)/hh*120)))
    return rows.length ? [hx + hw*Math.min(...rows.map(r=>r[0])), hx + hw*Math.max(...rows.map(r=>r[1]))] : [W/2,W/2]
  }
  const { bands } = await import('./geometry.js')
  function side(y, h, right) {
    h = Math.min(h, cueBox.y - gap - y)
    const [left, edge] = contour(y,h,bands)
    return right ? { x: edge+gap, y, w: W-margin-edge-gap, h } : { x: margin, y, w: left-gap-margin, h }
  }
  const pt = { x: margin, w: W-margin*2, y: cueBox.y+cueBox.h+gap, h: 0 }
  pt.h = H-margin-pt.y
  const mediaBox = portrait ? { x:margin,y:upper,w:W-2*margin,h:H*.19 } : side(H*.15,H*.30,false)
  const barsBox = portrait ? { x:margin,y:mediaBox.y+mediaBox.h+gap,w:W-2*margin,h:Math.max(0,hy-mediaBox.y-mediaBox.h-gap*2) } : side(H*.52,H*.20,false)
  const keywordsBox = portrait ? { ...pt,h:pt.h*.40 } : side(H*.20,H*.20,true)
  const pointBox = portrait ? { ...pt,y:pt.y+pt.h*.43,h:pt.h*.57 } : side(H*.46,H*.23,true)
  const url = params.mediaKind ? MG.asset('material') : ''
  let media
  if (url && params.mediaKind === 'video') {
    media = document.createElement('video')
    media.preload = 'auto'
    media.muted = true
    document.body.appendChild(media)
    await new Promise((resolve,reject)=>{
      media.addEventListener('loadeddata', resolve, { once: true })
      media.addEventListener('error', () => reject(Error('纸绘主播：视频素材无法解码')), { once: true })
      media.src = url
    })
  } else if (url) {
    media = new Image()
    media.src = url
    await media.decode()
  }
  function fit(img,x,y,w,h) {
    const iw = img.videoWidth || img.width, ih = img.videoHeight || img.height
    if (!iw || !ih || w <= 0 || h <= 0) return
    const z = Math.min(w/iw,h/ih)
    g.drawImage(img,x+(w-iw*z)/2,y+(h-ih*z)/2,iw*z,ih*z)
  }
  function face(img,x,y,w,h) {
    fit(img,hx+hw*(x-w/2),hy+hh*(y-h/2),hw*w,hh*h)
  }
  function text(value, box, px, fill, lines=1) {
    if (!value || box.w<=0 || box.h<=0) return
    const chunks = []
    for (const char of value) {
      if (!chunks.length || [...chunks[chunks.length-1]].length >= Math.ceil([...value].length/lines)) chunks.push(char)
      else chunks[chunks.length-1] += char
    }
    let font = Math.min(px, box.h/(chunks.length*1.18))
    g.font = '600 '+font+'px "Microsoft YaHei", sans-serif'
    const widest = Math.max(...chunks.map(chunk=>g.measureText(chunk).width))
    font *= Math.min(1, box.w / Math.max(1,widest))
    g.font = '600 '+font+'px "Microsoft YaHei", sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillStyle = fill
    chunks.forEach((chunk,i)=>g.fillText(chunk,box.x+box.w/2,box.y+box.h/2+(i-(chunks.length-1)/2)*font*1.17))
  }
  function paper(box, fill) {
    g.fillStyle = fill
    g.beginPath()
    g.roundRect(box.x,box.y,box.w,box.h,Math.min(16,box.h/6))
    g.fill()
  }
  const syllables = params.words.length ? params.words : params.cues.flatMap(cue => {
    const count = Math.max(1, Math.round((cue.endMs - cue.startMs) / 205))
    const length = (cue.endMs - cue.startMs) / count
    return Array.from({ length: count }, (_, i) => [cue.startMs + i * length, cue.startMs + (i + 1) * length])
  })
  const poses = [
    [rest, .083, .025], [parted, .084, .036], [narrow, .094, .043],
    [pursed, .057, .054], [neutral, .087, .065], [round, .069, .083], [open, .103, .093]
  ]
  const accents = [4, 2, 5, 3, 4, 6, 2, 4, 5, 1, 6]
  const smooth = (x) => {
    const t = Math.max(0, Math.min(1, x))
    return t * t * (3 - 2 * t)
  }
  const pulses = syllables.flatMap(([start, end], index) => {
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return []
    const count = Math.max(1, Math.round((end - start) / 215))
    const length = (end - start) / count
    return Array.from({ length: count }, (_, i) => ({
      start: start + i * length, end: start + (i + 1) * length,
      peak: start + (i + .42) * length, pose: accents[(index * 3 + i * 5) % accents.length]
    }))
  })
  const mouthLayer = document.createElement('canvas')
  mouthLayer.width = 256
  mouthLayer.height = 192
  const mouthCtx = mouthLayer.getContext('2d')
  function drawMouth(ms) {
    const weights = Array(poses.length).fill(0)
    for (const pulse of pulses) {
      if (ms < pulse.start - 38 || ms > pulse.end + 48) continue
      const strength = smooth((ms - pulse.start + 38) / (pulse.peak - pulse.start + 38)) *
        smooth((pulse.end + 48 - ms) / (pulse.end + 48 - pulse.peak))
      weights[pulse.pose] += strength
    }
    const speech = weights.reduce((a,b)=>a+b,0)
    weights[0] = 1 - Math.min(1, speech * 1.45)
    weights[1] += Math.min(.34, speech * .42) * (1 - Math.min(1, speech))
    const sum = weights.reduce((a,b)=>a+b,0) || 1
    const w = poses.reduce((total, pose, i) => total + pose[1] * weights[i] / sum, 0) * hw
    const h = poses.reduce((total, pose, i) => total + pose[2] * weights[i] / sum, 0) * hh
    mouthCtx.clearRect(0, 0, mouthLayer.width, mouthLayer.height)
    mouthCtx.globalCompositeOperation = 'lighter'
    poses.forEach(([img], i) => {
      if (weights[i] < .001) return
      mouthCtx.globalAlpha = weights[i] / sum
      mouthCtx.drawImage(img, 0, 0, mouthLayer.width, mouthLayer.height)
    })
    g.drawImage(mouthLayer, hx + hw*.5 - w/2, hy + hh*.614 - h/2, w, h)
  }
  MG.onRender(t => {
    const ms = t*1000
    g.fillStyle = background
    g.fillRect(0,0,W,H)
    g.drawImage(host,hx,hy,hw,hh)
    face(t % blinkEvery > blinkEvery-.13 ? blink : eyes,.5,.416,.276,.10)
    face(nose,.5,.512,.068,.09)
    drawMouth(ms)
    if (media) fit(media,mediaBox.x,mediaBox.y,mediaBox.w,mediaBox.h)
    if (params.bars.length && barsBox.h>4) {
      const bandWidth=barsBox.w*(portrait ? .78 : .80)
      const origin=barsBox.x+(barsBox.w-bandWidth)*(portrait ? .5 : 1)
      const unit=bandWidth/(params.bars.length*1.4)
      g.fillStyle=accent
      params.bars.forEach((value,i)=>{
        const h=(barsBox.h-2)*value/100*Math.min(1,t*2.6)
        g.fillRect(origin+unit*(i*1.4+.20),barsBox.y+barsBox.h-h,unit,h)
      })
    }
    if (params.keywords.length && keywordsBox.h>4) {
      const row = keywordsBox.h/params.keywords.length
      params.keywords.forEach((key,i)=>{
        const y = keywordsBox.y+i*row
        const slot = portrait ? keywordsBox : side(y,row*.87,true)
        const w = Math.min(slot.w*.93, Math.max(slot.w*.38, (key.length+1.2)*44*scale))
        const box = { x: slot.x+(portrait ? (slot.w-w)/2 : 0), y, w, h: row*.87 }
        paper(box,accent)
        text(key,{ ...box,x:box.x+10,w:box.w-20 },Math.min(W,H)*.044*scale,'#ffffff')
      })
    }
    text(params.point,pointBox,Math.min(W,H)*.046*scale,ink,params.point.length>13 ? 2 : 1)
    const cue = params.cues.find(c=>ms>=c.startMs && ms<c.endMs)
    if (cue) {
      paper(cueBox,'#fffaf0')
      text(cue.text,{ ...cueBox,x:cueBox.x+18,w:cueBox.w-36 },Math.min(W,H)*.050*scale,ink)
    }
  })
}
