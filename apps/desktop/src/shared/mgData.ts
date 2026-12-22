/**
 * MG 场景用的地图数据包：**不随软件分发**，用户同意后从 GitHub（经 jsDelivr 等镜像）下载到本机，
 * 之后场景里离线读 `kb-mg://data/<包>/<包内路径>`。
 *
 * 为什么不直接打包进软件：
 * - 中国行政区划数据（DataV 同源）的上游权属不清，只有仓库作者声明了 MIT；
 * - 历史疆域数据是 GPL-3.0（数据许可本身也有争议）。
 * 让用户自己点头下载，软件本身不分发这些数据；许可和来源在下载前说清楚。
 *
 * 版本钉死在具体 commit：上游改了数据，已经做好的片子重渲染也不会变样。
 */

export type MgDataFile = {
  /** 仓库内路径，也是本地存放的相对路径 */
  path: string
  /** 声明的字节数（下载后大小偏差超过 25% 视为坏文件）；approx = true 时只是估计（瓦片），只要求不是空文件 */
  bytes: number
  approx?: boolean
  /** 历史疆域：这份文件对应的年份（公元前为负数） */
  year?: number
  /** 不在 GitHub 上的文件：直接下载地址（按顺序换源） */
  urls?: string[]
}

export type MgDataPackId = 'china' | 'china-city' | 'history' | 'earth-hd'

/**
 * 按需下载的瓦片图层（earth-hd）：装包时只下一小套基础瓦片（也是「用户同意了」的标记），
 * 之后场景渲染时缺哪块，MG 渲染进程就按这里的地址去下哪块、存进包目录（kb-mg://data/<包>/<图层>/<z>/<y>/<x>.<ext>）。
 * 场景本身仍然不能联网：它只能请求 kb-mg://，下载由渲染进程按这张表（固定的主机、固定的路径格式）代办。
 */
export type MgTileLayer = {
  id: string
  name: string
  /** 4326 = 等距圆柱（GIBS：左上角 -180, 90，第 z 级每块 288/2^z 度）；3857 = Web 墨卡托（XYZ） */
  crs: '4326' | '3857'
  /** 下载地址模板：{z} {y} {x} */
  template: string
  ext: 'jpg' | 'png'
  tileSize: number
  maxZoom: number
}

export type MgDataPack = {
  id: MgDataPackId
  name: string
  summary: string
  license: string
  /** 给人看的来源地址 */
  source: string
  /** GitHub 上的数据（经 jsDelivr 等镜像下载）；文件写了 urls 的不用 */
  repo?: { owner: string; name: string; ref: string }
  files: MgDataFile[]
  /** 下了任何一个文件就算能用（历史疆域按年份、瓦片按需） */
  partial?: boolean
  /** 按需下载的瓦片图层 */
  tiles?: MgTileLayer[]
  /** 精度、合规等必须让用户 / AI 知道的事 */
  notes: string[]
  /** 场景里怎么用（写进 mg_reference） */
  usage: string
}

const GIBS = 'https://gibs.earthdata.nasa.gov/wmts'
/** NASA GIBS 的瓦片图层（全部是 NASA 发布的图像，公共领域） */
export const EARTH_HD_LAYERS: MgTileLayer[] = [
  {
    id: 'relief',
    name: '卫星地形图（Blue Marble 地形 + 海底地形）',
    crs: '4326',
    template: `${GIBS}/epsg4326/best/BlueMarble_ShadedRelief_Bathymetry/default/500m/{z}/{y}/{x}.jpeg`,
    ext: 'jpg',
    tileSize: 512,
    maxZoom: 7
  },
  {
    id: 'relief-merc',
    name: '卫星地形图（墨卡托，平面地图用）',
    crs: '3857',
    template: `${GIBS}/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg`,
    ext: 'jpg',
    tileSize: 256,
    maxZoom: 8
  },
  {
    id: 'night',
    name: '夜景灯光（VIIRS 2012）',
    crs: '4326',
    template: `${GIBS}/epsg4326/best/VIIRS_CityLights_2012/default/2012-01-01/500m/{z}/{y}/{x}.jpeg`,
    ext: 'jpg',
    tileSize: 512,
    maxZoom: 7
  }
]

/** 4326（GIBS）第 z 级：每块多少度、横竖各几块 */
export function gibs4326Grid(z: number): { span: number; cols: number; rows: number } {
  const span = 288 / 2 ** z
  return { span, cols: Math.ceil(360 / span - 1e-9), rows: Math.ceil(180 / span - 1e-9) }
}

/** 瓦片的下载地址（层不存在 / 越界返回 null） */
export function tileUrl(layer: MgTileLayer, z: number, y: number, x: number): string | null {
  if (!Number.isInteger(z) || !Number.isInteger(y) || !Number.isInteger(x) || z < 0 || z > layer.maxZoom || x < 0 || y < 0) return null
  if (layer.crs === '4326') {
    const g = gibs4326Grid(z)
    if (x >= g.cols || y >= g.rows) return null
  } else if (x >= 2 ** z || y >= 2 ** z) return null
  return layer.template.replace('{z}', String(z)).replace('{y}', String(y)).replace('{x}', String(x))
}

/** 装包时下的基础瓦片：两种投影的低级别全球（几 MB），渲染时再按需补高级别 */
function earthHdBaseFiles(): MgDataFile[] {
  const out: MgDataFile[] = []
  for (const layer of EARTH_HD_LAYERS) {
    const top = layer.id === 'relief-merc' ? 3 : layer.id === 'night' ? 1 : 2
    for (let z = 0; z <= top; z += 1) {
      const cols = layer.crs === '4326' ? gibs4326Grid(z).cols : 2 ** z
      const rows = layer.crs === '4326' ? gibs4326Grid(z).rows : 2 ** z
      for (let y = 0; y < rows; y += 1)
        for (let x = 0; x < cols; x += 1) {
          const url = tileUrl(layer, z, y, x)
          if (url) out.push({ path: `${layer.id}/${z}/${y}/${x}.${layer.ext}`, bytes: layer.tileSize === 512 ? 40000 : 15000, approx: true, urls: [url] })
        }
    }
  }
  return out
}

const HISTORY_FILES: Array<[string, number]> = [
  ['bc123000', 719044], ['bc10000', 782341], ['bc8000', 779787], ['bc5000', 3686090], ['bc4000', 786563], ['bc3000', 789242],
  ['bc2000', 858855], ['bc1500', 874767], ['bc1000', 875454], ['bc700', 881812], ['bc500', 915851], ['bc400', 899211],
  ['bc323', 888982], ['bc300', 909380], ['bc200', 948654], ['bc100', 958695], ['bc1', 1185421], ['100', 1182426],
  ['200', 1165201], ['300', 1184706], ['400', 1123300], ['500', 968264], ['600', 1025118], ['700', 966976],
  ['800', 977296], ['900', 1056118], ['1000', 1040461], ['1100', 1065110], ['1200', 1050917], ['1279', 1028721],
  ['1300', 1021630], ['1400', 1053803], ['1492', 3468360], ['1500', 1170331], ['1530', 1401257], ['1600', 1680222],
  ['1650', 1650748], ['1700', 1625990], ['1715', 1695707], ['1783', 1668045], ['1800', 1638994], ['1815', 2413409],
  ['1878', 1713853], ['1880', 1302639], ['1900', 1296950], ['1914', 1289554], ['1920', 1685651], ['1930', 1403416],
  ['1938', 1637285], ['1945', 1563965], ['1960', 1502004], ['1994', 1952340], ['2000', 1893869], ['2010', 1893860]
]

export const MG_DATA_PACKS: MgDataPack[] = [
  {
    id: 'china',
    name: '中国行政区划（省级 + 南海诸岛）',
    summary: '34 个省级行政区边界（含台湾省、香港、澳门）+ 南海诸岛与断续线；仓库说明国界按国内标准画法（含藏南、阿克赛钦）',
    license: 'MIT（仓库作者声明；数据与阿里云 DataV.GeoAtlas 同源）',
    source: 'https://github.com/Supeset/China-GeoData',
    repo: { owner: 'Supeset', name: 'China-GeoData', ref: '5822c4c0a0bdfd73327f9454976c8661bfd6ad9f' },
    files: [
      { path: 'geojson/china_province_full.geojson', bytes: 582522 },
      { path: 'geojson/china_province.geojson', bytes: 162746 }
    ],
    notes: [
      '面向国内公开发布、画出中国全国范围的地图，必须用这个包（或官方标准地图），不能用世界地图数据里的中国：那份缺藏南、阿克赛钦，台湾单列，没有南海诸岛。',
      '公开发布的全国地图按规定要与标准地图一致；只画局部（某几个省、一条路线）、做示意图时在画面角落注明「示意图」更稳妥。'
    ],
    usage:
      "const cn = await MGKit.geo.china()（在 MG.delay 里）→ { provinces, outline, southSea }；省份按名字找 MGKit.geo.province('四川')。" +
      'provinces 每个要素的 properties 有 adcode / name / center（[经, 纬]）/ centroid。'
  },
  {
    id: 'china-city',
    name: '中国地级市边界',
    summary: '全国地级行政区（地级市 / 州 / 盟）边界，3.9 MB',
    license: 'MIT（仓库作者声明；数据与阿里云 DataV.GeoAtlas 同源）',
    source: 'https://github.com/Supeset/China-GeoData',
    repo: { owner: 'Supeset', name: 'China-GeoData', ref: '5822c4c0a0bdfd73327f9454976c8661bfd6ad9f' },
    files: [{ path: 'geojson/china_province_city_full.geojson', bytes: 3869209 }],
    notes: ['只有要画到地级市一级（某省内的城市分布、城市高亮）才需要；省级地图用「中国行政区划」包就够了。'],
    usage: "const cities = await MGKit.geo.chinaCities()（在 MG.delay 里）→ 要素数组，properties 同省级包；MGKit.geo.city('成都')。"
  },
  {
    id: 'history',
    name: '世界历史疆域（公元前 12.3 万年 – 2010 年）',
    summary: '54 个年份的世界政权 / 文化区边界（每个年份一份，1–3.5 MB），可以只下需要的年份',
    license: 'GPL-3.0（数据本身的许可仓库里没有说清）',
    source: 'https://github.com/aourednik/historical-basemaps',
    repo: { owner: 'aourednik', name: 'historical-basemaps', ref: 'da7a4b735ecef70aebdc9c73e409d8a2500d50f3' },
    files: HISTORY_FILES.map(([key, bytes]) => ({
      path: `geojson/world_${key}.geojson`,
      bytes,
      year: key.startsWith('bc') ? -Number(key.slice(2)) : Number(key)
    })),
    partial: true,
    notes: [
      '边界是示意级精度，名称是英文、而且有的年份不准（例如 700 年的中国标成了 Sui Empire，实际是唐）：中国朝代要按史实自己标中文名，只把形状当示意。',
      '年份是离散的快照（…、600、700、800、…），要的年份没有时取最近的一份；那一份没下载时退到已下载里最近的一份（场景会提醒差了多少年）。'
    ],
    usage:
      "const w = await MGKit.geo.history(1279)（在 MG.delay 里；自动取最近的年份）→ { year, features }；properties.NAME 是政权名（英文）。" +
      "找某个政权：w.features.filter((f) => /Mongol/.test(f.properties.NAME || ''))"
  },
  {
    id: 'earth-hd',
    name: '高清卫星底图（NASA，按需下载）',
    summary: '镜头推到国家 / 城市一级时用的高清卫星地形图和夜景灯光。装包只下几 MB 基础瓦片，之后渲染时缺哪块下哪块（每块 15–60 KB），存在本机、下次不再下',
    license: '公共领域（NASA 发布的图像，可商用；建议在片尾或简介注明「图像来源：NASA」）',
    source: 'https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api',
    files: earthHdBaseFiles(),
    partial: true,
    tiles: EARTH_HD_LAYERS,
    notes: [
      '没装时地图 / 地球用软件自带的 4096 像素卫星图：全球、大洲一级够清楚，推到一个国家以内会发糊。',
      '渲染时要联网补瓦片（NASA GIBS，gibs.earthdata.nasa.gov）；断网时缺的瓦片不画，退回自带的卫星图。',
      '最高精度约 500 米 / 像素（城市级能看清山川河流海岸，看不清街道）。'
    ],
    usage:
      "装了之后不用改代码：平面地图（卫星图模式）和太空地球自动用。手写场景：MG.config.data.includes('earth-hd') 时读 " +
      'kb-mg://data/earth-hd/relief/{z}/{y}/{x}.jpg（等距圆柱，第 z 级每块 512 像素、288/2^z 度，左上角 -180, 90，z 0–7）、' +
      'relief-merc/{z}/{y}/{x}.jpg（Web 墨卡托 256 像素，z 0–8）、night/{z}/{y}/{x}.jpg（夜景，等距圆柱同 relief）。'
  }
]

export function mgDataPack(id: string): MgDataPack | undefined {
  return MG_DATA_PACKS.find((p) => p.id === id)
}

export type MgDataStatus = {
  id: MgDataPackId
  name: string
  summary: string
  license: string
  source: string
  notes: string[]
  usage: string
  /** 全部文件的字节数 */
  bytes: number
  installedFiles: number
  totalFiles: number
  installed: boolean
  /** 历史疆域：已经下好的年份 */
  years?: number[]
  /** 历史疆域：可以下的全部年份 */
  availableYears?: number[]
}

export type MgDataInstallRequest = {
  pack: string
  /** 只对 history 有效：要哪些年份（取最近的快照）；不给 = 全部 */
  years?: number[]
}

export type MgDataInstallResult =
  | { ok: true; pack: MgDataPackId; files: number; bytes: number; skipped: number; years?: number[] }
  | { ok: false; message: string }

export type MgDataProgress = { pack: string; file: string; index: number; count: number; received: number; total: number }

/** 历史疆域：给定年份最近的那份快照 */
export function nearestHistoryYear(year: number): number {
  const years = (mgDataPack('history')?.files ?? []).map((f) => f.year as number)
  return years.reduce((best, y) => (Math.abs(y - year) < Math.abs(best - year) ? y : best), years[0] ?? 0)
}
