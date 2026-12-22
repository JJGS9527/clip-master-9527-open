/** OpenMapTiles 数据按整数瓦片坐标保存。底图、标记和比例尺共用同一局部地面尺度。 */
import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate'

export const ATLAS_LEVELS = [
  { z: 9, max: 100000 },
  { z: 11, max: 26000 },
  { z: 13, max: 6200 },
  { z: 14, max: 1600 }
]
export const EARTH = 2 * Math.PI * 6378137
export function mercator(lon: number, lat: number): [number, number] {
  return [(lon + 180) / 360, (1 - Math.asinh(Math.tan((Math.min(85, Math.max(-85, lat)) * Math.PI) / 180)) / Math.PI) / 2]
}
export function circumference(lat: number): number {
  return EARTH * Math.cos((lat * Math.PI) / 180)
}
export type AtlasTile = {
  x: number
  y: number
  z: number
  // 各层的折线 / 多边形环，每瓦片 4096 单位
  paths: Record<string, number[][]>
  names: [number, number, string, number][]
}
export type AtlasPack = { revision: string; tiles: AtlasTile[] }
export function packAtlas(pack: AtlasPack): string {
  const raw = strToU8(JSON.stringify(pack))
  if (raw.length > 32000000) throw Error('底图范围过大，请把不同地区分成多段制作')
  const compressed = deflateSync(raw, { level: 5 })
  let binary = ''
  for (let i = 0; i < compressed.length; i += 16384) binary += String.fromCharCode(...compressed.subarray(i, i + 16384))
  return raw.length + ':' + btoa(binary)
}
export function unpackAtlas(source: string): AtlasPack {
  const i = source.indexOf(':')
  const n = Number(source.slice(0, i))
  if (i < 1 || !Number.isInteger(n) || n <= 0 || n > 32000000) throw Error('地图数据长度无效')
  const buf = Uint8Array.from(atob(source.slice(i + 1)), (c) => c.charCodeAt(0))
  const out = inflateSync(buf, { out: new Uint8Array(n) })
  if (out.length !== n) throw Error('地图数据不完整')
  return JSON.parse(strFromU8(out))
}
export const ATLAS_STYLE = {
  land: '#f3ebd9',
  water: '#70b7ca',
  green: '#b3d2ad',
  accent: '#b9472b',
  title: '西贡',
  period: '1950',
  note: '实景地理 · 历史场景示意',
  font: 'Microsoft YaHei',
  cleanNear: true,
  shadow: 100,
  texture: 100,
  labelSize: 100,
  road: 100,
  building: 100,
  lon: 106.7067,
  lat: 10.7688,
  span: 10000,
  tilt: 0,
  bearing: 0,
  labels: true,
  hud: true
}
export const ATLAS_MODELS = [
  ['pin', '地点'],
  ['press', '随军记者'],
  ['olive', '钢盔木偶'],
  ['straw', '凉帽木偶'],
  ['medic', '救护员'],
  ['truck', '篷布卡车'],
  ['boat', '木船'],
  ['palm', '椰树'],
  ['hut', '茅屋'],
  ['grove', '灌木与草丛'],
  ['crate', '货箱'],
  ['bridge', '木桥'],
  ['tent', '帐篷']
] as const
export type AtlasItem = {
  id: string
  lon: number
  lat: number
  kind: string
  text: string
  color: string
  size: number
  bearing: number
  minWidth: number
  maxWidth: number
  lift: number
}
export type AtlasFrame = {
  source: string
  width: number
  height: number
  t: number
  span: number
  lon: number
  lat: number
  tilt: number
  bearing: number
  land: string
  water: string
  green: string
  accent: string
  title: string
  period: string
  note: string
  font: string
  labelSize: number
  cleanNear: boolean
  shadow: number
  texture: number
  road: number
  building: number
  labels: boolean
  hud: boolean
  items: AtlasItem[]
}
