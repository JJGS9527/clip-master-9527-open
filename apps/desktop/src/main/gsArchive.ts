import { createHash } from 'node:crypto'
import { inflateRawSync, crc32 } from 'node:zlib'
import { readFile, stat } from 'node:fs/promises'
import { gsPackage, type GsLoaded } from '../../../../packages/project-schema/src/gsMotion'

export const GS_LIMIT = 16 * 1024 * 1024
const limits: Record<string, number> = {
  'manifest.json': 16, 'AI/rules.json': 512, 'Design/theme.json': 16, 'Scenes/scenes.json': 1024,
  'README.md': 64, 'AI/director.md': 64, 'License/license.txt': 32,
  'Preview/cover.jpg': 1024, 'Preview/demo.webm': 12288
}
const directories = ['AI/', 'Design/', 'Scenes/', 'Preview/', 'License/','Drawing/','Motion/','Camera/','Layout/','Components/','Shaders/','3D/','Assets/','Typography/','Audio/']
function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error('GSmotion · ' + message)
}

// Deliberately small ZIP profile. Read only named members into bounded buffers, never extract to disk.
export function decodeGsArchive(buf: Buffer, preview = false): GsLoaded {
  check(buf.length >= 22 && buf.length <= GS_LIMIT, '包大小应在 22 字节到 16 MiB 之间')
  const u16 = (i: number) => buf.readUInt16LE(i)
  const u32 = (i: number) => buf.readUInt32LE(i)
  const end = buf.length - 22
  check(u32(end) === 0x06054b50 && u16(end + 20) === 0 && u32(end + 4) === 0, '需要单卷 ZIP，不能有归档注释')
  const count = u16(end + 10)
  let pos = u32(end + 16)
  const central = pos
  check(count >= 4 && count <= 52 && u16(end + 8) === count && pos + u32(end + 12) === end, '中央目录或条目数异常')
  const files = new Map<string, Buffer>()
  const ranges: [number, number][] = []
  for (let i = 0; i < count; i++) {
    check(pos + 46 <= end && u32(pos) === 0x02014b50, '中央目录截断')
    const flags = u16(pos + 8), method = u16(pos + 10), sum = u32(pos + 16)
    const packed = u32(pos + 20), size = u32(pos + 24), len = u16(pos + 28)
    const next = pos + 46 + len + u16(pos + 30) + u16(pos + 32)
    const p = u32(pos + 42)
    check(next <= end && len && u16(pos + 34) === 0 && p + 30 <= central, '文件位置越界')
    const name = buf.toString('latin1', pos + 46, pos + 46 + len)
    const dir = directories.includes(name)
    const script=directories.includes(name.split('/')[0]+'/')&&/^[A-Za-z0-9]+\/[a-zA-Z][a-zA-Z0-9_-]{0,47}\.js$/.test(name)
    check(!files.has(name) && (dir || script || Object.hasOwn(limits, name)), '重复或未允许的路径 ' + name.slice(0, 100))
    const mode = u32(pos + 38) >>> 28
    check(mode === 0 || mode === (dir ? 4 : 8), '禁止链接或特殊文件 ' + name)
    check(!(flags & ~0x0806) && [0,8].includes(method) && size <= (dir ? 0 : script ? 262144 : limits[name] * 1024), '压缩方式、标志或大小不支持 ' + name)
    check(u32(p) === 0x04034b50 && u16(p + 6) === flags && u16(p + 8) === method && u32(p + 14) === sum &&
      u32(p + 18) === packed && u32(p + 22) === size && u16(p + 26) === len &&
      buf.toString('latin1', p + 30, p + 30 + len) === name, '本地头与中央目录不符 ' + name)
    const start = p + 30 + len + u16(p + 28)
    check(start + packed <= central, '条目截断 ' + name)
    ranges.push([p, start + packed])
    const bytes = buf.subarray(start, start + packed)
    const raw = method === 0 ? bytes : inflateRawSync(bytes, { maxOutputLength: Math.max(1, size) })
    check(raw.length === size && crc32(raw) === sum, '长度或 CRC32 不符 ' + name)
    files.set(name, raw)
    pos = next
  }
  ranges.sort(([a],[b]) => a-b)
  check(pos === end && ranges.every(([p,q], i) => p === (i ? ranges[i-1][1] : 0) && q <= central)
    && ranges.at(-1)?.[1] === central, 'ZIP 区间重叠或含额外数据')
  const json = (path: string): unknown => {
    const bytes = files.get(path)
    check(bytes, '缺少 ' + path)
    try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) }
    catch { throw new Error('GSmotion · 无法读取 UTF-8 JSON ' + path) }
  }
  const result = gsPackage.safeParse({
    manifest: json('manifest.json'), rules: json('AI/rules.json'), theme: json('Design/theme.json'), scenes: json('Scenes/scenes.json')
  })
  if (!result.success) throw new Error('GSmotion · ' + result.error.issues.slice(0, 4)
    .map(v => v.path.join('.') + ' ' + v.message).join(' / ').slice(0, 600))
  const data = result.data, { manifest } = data
  const scripts=manifest.entry.program??[]
  check([...files.keys()].filter(k=>k.endsWith('.js')).every(k=>scripts.includes(k)),'存在未声明的程序文件')
  let total=0
  const program=scripts.map(k=>{
    const bytes=files.get(k)
    check(bytes&&bytes.length,'缺少程序文件 '+k)
    total+=bytes.length
    check(total<=1024*1024,'程序总量超过 1 MiB')
    return new TextDecoder('utf-8',{fatal:true}).decode(bytes)
  }).join('\n;\n')
  const cover = files.get('Preview/cover.jpg'), video = files.get('Preview/demo.webm')
  check(!!cover === !!manifest.preview && !!video === !!manifest.preview, '封面、视频和 preview 必须同时提供或同时省略')
  if (cover && video) {
    check(cover.length > 4 && cover.readUInt16BE(0) === 0xffd8 && cover.readUInt16BE(cover.length-2) === 0xffd9, '封面不是 JPEG')
    check(video.length > 4 && video.readUInt32BE(0) === 0x1a45dfa3 && video.subarray(0, 1024).includes('webm'), '预览不是 WebM')
  }
  return {
    key: manifest.id + '@' + manifest.version, manifest, data, ...(program?{program}:{}),
    digest: createHash('sha256').update(buf).digest('hex'),
    ...(preview && cover && video ? {
      cover: 'data:image/jpeg;base64,' + cover.toString('base64'),
      video: 'data:video/webm;base64,' + video.toString('base64')
    } : {})
  }
}

export async function readGsArchive(path: string, preview = false) {
  const info = await stat(path)
  check(info.isFile() && info.size <= GS_LIMIT, '需要 ≤16 MiB 的普通文件')
  const bytes = await readFile(path)
  return { bytes, loaded: decodeGsArchive(bytes, preview) }
}
