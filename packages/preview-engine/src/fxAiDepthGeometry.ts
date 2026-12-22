import { clamp, rgba, shade } from './motionLib/kit'

export type AiDepthContext = CanvasRenderingContext2D
export type Point = readonly [number, number]
type Point3 = readonly [number, number, number]

export type PanelPose = {
  x: number; y: number; w: number; h: number; z: number
  yaw: number; pitch: number; roll: number; thickness: number
}

export function polygon(c: AiDepthContext, points: readonly Point[]): void {
  c.beginPath()
  c.moveTo(...points[0]!)
  for (const point of points.slice(1)) c.lineTo(...point)
  c.closePath()
}

const outline = (w: number, h: number): Point[] => {
  const cut = Math.min(w,h) * .085
  return [[cut,0],[w-cut,0],[w,cut],[w,h-cut],[w-cut,h],[cut,h],[0,h-cut],[0,cut]]
}

export function projectPanel(p: PanelPose): (x: number, y: number, z?: number) => Point3 {
  const sr = Math.sin(p.roll), cr = Math.cos(p.roll)
  const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw)
  const sx = Math.sin(p.pitch), cx = Math.cos(p.pitch)
  const distance = Math.max(p.w,p.h) * 2.35
  return (x, y, dz = 0) => {
    const a = x - p.w / 2
    const b = y - p.h / 2
    const tx = a * cy + dz * sy
    const tz = -a * sy + dz * cy
    const ty = b * cx - tz * sx
    const z = tz * cx + b * sx + p.z
    const k = distance / Math.max(distance * .43, distance - z)
    return [p.x + (tx * cr - ty * sr) * k, p.y + (tx * sr + ty * cr) * k, z]
  }
}

let artwork: OffscreenCanvas | HTMLCanvasElement | undefined

function paintArtwork(c: AiDepthContext, pose: PanelPose, accent: string,
  project: ReturnType<typeof projectPanel>, inside: (c: AiDepthContext) => void): void {
  const {w,h} = pose
  artwork ??= typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(1,1) : document.createElement('canvas')
  const image = artwork
  const iw = Math.max(1,Math.ceil(w))
  const ih = Math.max(1,Math.ceil(h))
  if (image.width !== iw) image.width = iw
  if (image.height !== ih) image.height = ih
  const g = image.getContext('2d') as AiDepthContext | null
  if (!g) return
  g.setTransform(iw/w,0,0,ih/h,0,0)
  const base = g.createLinearGradient(0,0,w,h)
  base.addColorStop(0,'#FFFFFF')
  base.addColorStop(.48,'#F5FBFF')
  base.addColorStop(1,shade(accent,.81))
  g.fillStyle = base
  g.fillRect(0,0,w,h)
  inside(g)

  const triangle = (a: Point3, b: Point3, d: Point3, x: number, y: number, dx: number, dy: number): void => {
    const xx = (b[0]-a[0])/dx, xy = (b[1]-a[1])/dx
    const yx = (d[0]-a[0])/dy, yy = (d[1]-a[1])/dy
    const [cx,cy] = [(a[0]+b[0]+d[0])/3,(a[1]+b[1]+d[1])/3]
    const clip = [a,b,d].map(([u,v]): Point => {
      const r = Math.max(.01,Math.hypot(u-cx,v-cy))
      return [u+.65*(u-cx)/r,v+.65*(v-cy)/r]
    })
    c.save()
    polygon(c,clip)
    c.clip()
    c.transform(xx,xy,yx,yy,a[0]-xx*x-yx*y,a[1]-xy*x-yy*y)
    c.drawImage(image,0,0,w,h)
    c.restore()
  }

  // A continuous source texture is mapped through shared 3D vertices. The
  // small overlap avoids hairline gaps along rasterized triangle boundaries.
  const columns = 7, rows = 4
  const dx = w/columns, dy = h/rows
  for (let i=0;i<columns;i+=1) {
    for (let j=0;j<rows;j+=1) {
      const x = i*dx, y = j*dy
      const a = project(x,y), b = project(x+dx,y), d = project(x,y+dy), f = project(x+dx,y+dy)
      triangle(a,b,d,x,y,dx,dy)
      triangle(f,d,b,x+dx,y+dy,-dx,-dy)
    }
  }
}

export function drawSolidPanel(c: AiDepthContext, pose: PanelPose, accent: string,
  inside: (c: AiDepthContext) => void): void {
  const project = projectPanel(pose)
  const {w,h} = pose
  const front = outline(w,h)
  const face = front.map(([x,y]) => project(x,y))
  const back = front.map(([x,y]) => project(x,y,-pose.thickness))
  const asPoints = (points: readonly Point3[]): Point[] => points.map(([x,y]) => [x,y])
  const sides = face.map((v,i) => {
    const next = (i + 1) % face.length
    const vertices = [v, face[next]!, back[next]!, back[i]!]
    return { vertices, z: vertices.reduce((sum, p) => sum + p[2], 0), i }
  }).sort((a,b) => a.z - b.z)
  const S = Math.min(w,h)
  c.save()
  c.shadowColor = rgba('#224F94', .29)
  c.shadowBlur = S * .115
  c.shadowOffsetX = S * .026
  c.shadowOffsetY = S * .075
  polygon(c,asPoints(back))
  c.fillStyle = rgba(accent,.26)
  c.fill()
  c.shadowColor = 'transparent'
  for (const {vertices,i} of sides) {
    polygon(c,asPoints(vertices))
    c.fillStyle = shade(accent,[.50,.33,.08,-.10,.23,.35,.52,.66][i]!)
    c.fill()
  }
  const sheen = c.createLinearGradient(pose.x - w / 2, pose.y - h / 2, pose.x + w / 2, pose.y + h / 2)
  sheen.addColorStop(0,'#FFFFFF')
  sheen.addColorStop(.48,'#F5FBFF')
  sheen.addColorStop(1,shade(accent,.81))
  polygon(c,asPoints(face))
  c.fillStyle = sheen
  c.fill()
  c.lineWidth = Math.max(.75,S * .006)
  c.strokeStyle = '#F8FCFF'
  c.stroke()
  c.clip()

  paintArtwork(c,pose,accent,project,inside)
  c.restore()
}

export function ink(c: AiDepthContext, value: string, x: number, y: number, px: number, width: number,
  color = '#112A50', weight = 650, align: CanvasTextAlign = 'left'): void {
  if (!value || width <= 0) return
  const text = Array.from(value.trim()).slice(0,100).join('')
  const family = '"Microsoft YaHei", "Noto Sans SC", sans-serif'
  c.font = `${weight} ${px}px ${family}`
  const fit = clamp(width / Math.max(.01,c.measureText(text).width),.38,1)
  c.font = `${weight} ${px * fit}px ${family}`
  c.fillStyle = color
  c.textAlign = align
  c.textBaseline = 'middle'
  c.fillText(text,x,y,width)
}
