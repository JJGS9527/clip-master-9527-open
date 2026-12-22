import { deflateRawSync } from 'node:zlib'

/**
 * 打一个普通的 zip 包（单盘、不分卷、不加密，名字按 UTF-8 记）。整个包在内存里拼，只给小文件用：技能包、配置这类几 KB 的东西。
 *
 * 仓库里原来只有读 zip 的代码（插件包、.motion 模板、docx），没有写的；为几 KB 的技能包引一个依赖不值得。
 * 每个文件试一次 deflate，压不小就原样存；不写目录条目（和 Anthropic 打技能包的脚本一样，解压时目录自动建出来）。
 */

export type ZipEntry = { path: string; data: Buffer | string }

const CRC_TABLE = ((): Uint32Array => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(data: Buffer): number {
  let c = 0xffffffff
  for (let i = 0; i < data.length; i += 1) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

/** zip 里的时间是 MS-DOS 格式（本地时间，秒按 2 秒取整，最早 1980 年） */
function dosTime(at: Date): { time: number; date: number } {
  const year = Math.min(2107, Math.max(1980, at.getFullYear()))
  return {
    time: (at.getHours() << 11) | (at.getMinutes() << 5) | Math.floor(at.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((at.getMonth() + 1) << 5) | at.getDate()
  }
}

/** 名字里只认相对路径（不许 ..、盘符、开头的斜杠），分隔符统一成 / */
function entryName(path: string): Buffer {
  const name = path.replace(/\\/g, '/')
  if (!name || name.startsWith('/') || /^[a-zA-Z]:/.test(name) || name.split('/').some((part) => part === '..' || part === '')) {
    throw new Error(`zip 里的路径不合法：${path}`)
  }
  return Buffer.from(name, 'utf8')
}

export function buildZip(entries: readonly ZipEntry[], at: Date = new Date()): Buffer {
  const { time, date } = dosTime(at)
  const parts: Buffer[] = []
  const central: Buffer[] = []
  let offset = 0
  for (const entry of entries) {
    const name = entryName(entry.path)
    const raw = typeof entry.data === 'string' ? Buffer.from(entry.data, 'utf8') : entry.data
    const packed = deflateRawSync(raw)
    const deflate = packed.length < raw.length
    const body = deflate ? packed : raw
    const crc = crc32(raw)
    // 通用标志第 11 位：文件名是 UTF-8；方法 8 = deflate，0 = 原样存
    const flags = 0x0800
    const method = deflate ? 8 : 0
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(flags, 6)
    local.writeUInt16LE(method, 8)
    local.writeUInt16LE(time, 10)
    local.writeUInt16LE(date, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(body.length, 18)
    local.writeUInt32LE(raw.length, 22)
    local.writeUInt16LE(name.length, 26)
    local.writeUInt16LE(0, 28)
    parts.push(local, name, body)
    const record = Buffer.alloc(46)
    record.writeUInt32LE(0x02014b50, 0)
    record.writeUInt16LE(20, 4)
    record.writeUInt16LE(20, 6)
    record.writeUInt16LE(flags, 8)
    record.writeUInt16LE(method, 10)
    record.writeUInt16LE(time, 12)
    record.writeUInt16LE(date, 14)
    record.writeUInt32LE(crc, 16)
    record.writeUInt32LE(body.length, 20)
    record.writeUInt32LE(raw.length, 24)
    record.writeUInt16LE(name.length, 28)
    // 30–41：扩展字段 / 注释长度、磁盘号、内部 / 外部属性，都是 0
    record.writeUInt32LE(offset, 42)
    central.push(record, name)
    offset += local.length + name.length + body.length
  }
  const centralSize = central.reduce((sum, part) => sum + part.length, 0)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(centralSize, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...parts, ...central, end])
}
