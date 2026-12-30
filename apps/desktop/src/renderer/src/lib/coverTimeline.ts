import { createEmptyTimeline, createId, createTrack, getTimeline, syncTimelineTracks, type Asset, type Clip } from '@kb/project-schema'
import { registerGsDesigns, type ObjectChange, type ObjectDescriptor, type ObjectState } from '@kb/preview-engine'
import { useEditor } from '../store'
import { useCover } from '../store/coverStore'
import { markHistory } from './history'
import { revealTimeline } from '../layout/flexLayout'
import { coverLayerBox, coverSize, drawCoverLayer, COVER_KIND_LABEL, type CoverSpecLayer } from './coverDraw'
import { persistCoverImage } from './coverFrames'

type Sheet = { width: number; height: number; animate: boolean; layers: CoverSpecLayer[] }
type Options = { width: number; height: number; inputs: HTMLCanvasElement[] }

function descriptor(layer: CoverSpecLayer): ObjectDescriptor {
  const text = layer.kind === 'text' ? layer.text :
    (layer.kind === 'sticker' || layer.kind === 'motion') && typeof layer.params.text === 'string' ? layer.params.text : undefined
  const color = layer.kind === 'text' || layer.kind === 'brush' ? layer.color :
    layer.kind === 'shape' ? layer.fill || layer.stroke : undefined
  return {
    key: layer.key, name: (layer.name || text || COVER_KIND_LABEL[layer.kind]).slice(0, 96),
    kind: text !== undefined && layer.kind === 'text' ? 'text' : layer.kind,
    children: [], text: text?.slice(0,4096), color: color && /^#[0-9a-f]{6}$/i.test(color) ? color : undefined
  }
}

function adjusted(source: CoverSpecLayer, mod: ObjectChange): CoverSpecLayer {
  const layer = { ...source, visible: true, opacity: (source.opacity ?? 1) * (mod.alpha ?? 1) }
  switch (layer.kind) {
    case 'text':
      layer.text = mod.text ?? layer.text
      layer.color = mod.tint ?? layer.color
      layer.size *= mod.fontSize ?? 1
      layer.letterSpacing = (layer.letterSpacing ?? 0) + (mod.spacing ?? 0)
      break
    case 'shape':
      if (mod.tint && (!layer.fill || layer.fill === 'transparent') && layer.stroke) layer.stroke = mod.tint
      else if (mod.tint) layer.fill = mod.tint
      break
    case 'brush':
      if (mod.tint) layer.color = mod.tint
      break
    case 'image':
      if (mod.focusX !== undefined) layer.focusX = Math.max(0, Math.min(1, (layer.focusX ?? .5) + mod.focusX))
      if (mod.focusY !== undefined) layer.focusY = Math.max(0, Math.min(1, (layer.focusY ?? .5) + mod.focusY))
      if (mod.zoom !== undefined) layer.zoom = Math.max(1, Math.min(4, (layer.zoom ?? 1) * mod.zoom))
      break
    default:
      if (mod.text !== undefined || mod.tint) layer.params = {
        ...layer.params, ...(mod.text !== undefined ? { text: mod.text } : {}), ...(mod.tint ? { color: mod.tint } : {})
      }
  }
  return layer
}

// Only the drawing recipe is serialized. Image pixels come from normal project
// assets so media relinking, cache relocation and re-opening use the same inputs.
export async function mountCoverLayers(data: unknown, { width, height, inputs }: Options) {
  const sheet = data as Sheet
  if (!sheet || !Array.isArray(sheet.layers) || !sheet.width || !sheet.height) throw Error('封面图层数据不完整')
  await document.fonts.ready
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  const scale = Math.min(width / sheet.width, height / sheet.height)
  const W = Math.round(sheet.width * scale)
  const H = Math.round(sheet.height * scale)
  const lookup = new Map(sheet.layers.map(l => [l.key, l]))
  return {
    canvas, objects: sheet.layers.map(descriptor),
    render(seconds: number, state?: ObjectState) {
      ctx.reset()
      ctx.translate((width - W) / 2, (height - H) / 2)
      ctx.beginPath()
      ctx.rect(0, 0, W, H)
      ctx.clip()
      const all = state?.items ?? sheet.layers.filter(l => l.visible !== false).map(l => ({key:l.key,time:seconds}))
      for (const mod of all as ObjectChange[]) {
        const source = lookup.get(mod.key)
        if (!source) continue
        const layer = adjusted(source, mod)
        ctx.save()
        try {
          if (mod.x || mod.y) ctx.translate((mod.x ?? 0) * W, (mod.y ?? 0) * H)
          if (mod.size !== undefined || mod.angle) {
            const {cx,cy} = coverLayerBox(layer,W,H)
            ctx.translate(cx, cy)
            ctx.rotate((mod.angle ?? 0) * Math.PI / 180)
            ctx.scale(mod.size ?? 1, mod.size ?? 1)
            ctx.translate(-cx, -cy)
          }
          const bitmap = layer.kind === 'image' ? inputs[Number(layer.src)] : undefined
          if (layer.kind === 'image' && !bitmap) throw Error('封面缺少图片素材')
          if (layer.key === 'cover-base' && layer.kind === 'shape') {
            ctx.globalAlpha = layer.opacity ?? 1
            ctx.fillStyle = layer.fill || '#1b2130'
            ctx.fillRect(0,0,W,H)
          } else drawCoverLayer(ctx, layer, W, H, sheet.animate ? mod.time : undefined, bitmap)
        } finally {
          ctx.restore()
        }
      }
    },
    dispose() { lookup.clear(); canvas.width = canvas.height = 0 }
  }
}

export async function placeCoverLayers(args: Record<string,unknown> = {}) {
  const spec = useCover.getState().spec()
  if (!spec.layers.length && !spec.bgSrc && !spec.bgDataUrl) throw Error('封面还是空的')
  const project = useEditor.getState().project
  const {W,H} = coverSize(spec.aspect, project.width, project.height)
  const duration = Number(args.durationSec ?? 5)
  const newLine = args.place !== 'at'
  const start = newLine ? 0 : Number(args.startSec ?? 0)
  if (!Number.isFinite(duration) || duration <= 0 || duration > 3600 || !Number.isFinite(start) || start < 0) {
    throw Error('封面时长须在 0 至 3600 秒之间，开始时间不能为负')
  }
  const startFrame = Math.round(start * project.fps)
  const totalFrames = Math.max(1, Math.round(duration * project.fps))
  const layers: CoverSpecLayer[] = [
    {key:'cover-base', kind:'shape', shape:'rect', name:'底色', fill:spec.bgColor || '#1b2130', x:.5, y:.5, w:1,h:1}
  ]
  const background = spec.bgSrc || spec.bgDataUrl
  if (background) layers.push({ key:'cover-bg', kind:'image', name:'底图', x:.5, y:.5, w:1, h:1, src:background, fit:spec.bgFit })
  spec.layers.forEach((layer, i) => layers.push({ ...layer, key:'cover-'+layer.kind+'-'+(i+1) }))
  const inputIds = new Map<string, number>()
  const images: Asset[] = []
  const added: Asset[] = []
  async function bind(src: string): Promise<number> {
    const bound = inputIds.get(src)
    if (bound !== undefined) return bound
    let file = src
    const data = /^data:(image\/(?:jpeg|png));base64,(.+)$/i.exec(src)
    if (data) file = await persistCoverImage(data[2], data[1] as 'image/jpeg'|'image/png', 'cover-'+createId('img'))
    if (!file || /^(data|https?|blob):/i.test(file)) throw Error('请先把图片保存到工程媒体目录')
    let asset = project.assets.find(a => a.kind === 'image' && a.path === file)
    if (!asset) {
      const response = await window.desktop.importMediaPaths([file],project.fps)
      asset = response.assets[0] as Asset | undefined
      if (asset?.kind !== 'image') throw Error('封面图片无法导入，请检查图片位置')
      added.push(asset)
    }
    const index = images.push(asset)-1
    inputIds.set(src,index)
    return index
  }
  for (const layer of layers) {
    if (layer.kind !== 'image') continue
    try { layer.src = String(await bind(layer.src)) }
    catch (error) {
      if (layer.key !== 'cover-bg' || !spec.bgDataUrl || spec.bgDataUrl === layer.src) throw error
      layer.src = String(await bind(spec.bgDataUrl))
    }
  }
  if (images.length > 128 || layers.length > 4096) throw Error('一组封面最多支持 128 张图片、4096 层')
  const kit: Sheet = { width:W, height:H, animate:args.animate === true, layers }
  const params = JSON.stringify({ family:'cover', kit, media:images.map((_,i) => ({key:'source'+i})) })
  if (params.length > 524288) throw Error('图层数据过大，请分批放入')
  if (useEditor.getState().project !== project) throw Error('导入图片时工程发生变化，请重试')
  const nodes = layers.map(descriptor)
  const motion = 'obj3d-'+crypto.randomUUID()
  const title = String(args.name || '封面图层').slice(0,90)
  const asset: Asset = { id:createId('asset'), name:title, kind:'motion', path:'kb-motion:'+motion, hasAudio:false,
    durationFrames:totalFrames,durationSec:totalFrames/project.fps,
    nativeScene:{params,inputs:images.map(a=>({id:a.id,from:0})),nodes} }
  const timeline = newLine ? createEmptyTimeline(title) : getTimeline(project)
  const group = createId('parts')
  const keys = nodes.map(n=>n.key)
  const tracks = layers.map(()=>createTrack('video',''))
  const clips: Clip[] = nodes.map((n,i)=>({
    id:createId('clip'), trackId:tracks[i].id, assetId:asset.id, inFrame:0, outFrame:totalFrames,
    startFrame, volume:1, opacity:1, hasVideo:true, hasAudio:false, hidden:layers[i].visible === false,
    motion:{id:motion,durationFrames:totalFrames,params:{}},
    element:{totalFrames,label:n.name,node:{key:n.key,kind:n.kind,text:n.text,color:n.color,keys,order:i,group}}
  }))
  const current = timeline.tracks.filter(tr=> !newLine || tr.kind !== 'video')
  const above = current.filter(tr=>tr.kind==='subtitle')
  const rest = current.filter(tr=>tr.kind!=='subtitle')
  const result = syncTimelineTracks({ ...timeline, tracks:[...above,...tracks.reverse(),...rest], clips:[...timeline.clips,...clips] })
  const next = { ...project, activeTimelineId:result.id, assets:[...project.assets,...added,asset],
    timelines:newLine ? [...project.timelines,result] : project.timelines.map(t=>t.id===result.id?result:t) }
  registerGsDesigns(next)
  markHistory('封面图层放入时间线')
  const message = '已在「'+result.name+'」放入 '+clips.length+' 个独立封面片段'
  useEditor.setState(state=>({project:next,selectedClipId:clips.at(-1)!.id,selectedClipIds:[clips.at(-1)!.id],
    playing:false,playheads:{...state.playheads,[result.id]:startFrame},status:message}))
  revealTimeline({id:result.id,name:result.name})
  return {ok:true,message,timelineId:result.id,clips:clips.map(c=>({clipId:c.id,trackId:c.trackId,label:c.element!.label,key:c.element!.node!.key}))}
}
