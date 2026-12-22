import { closeSync, fstatSync, openSync, readSync } from 'node:fs'

/**
 * MP4 是不是转到一半的残缺文件：顶层盒子一路走到文件末尾都没有索引（moov），
 * 就是 ffmpeg 还没写索引就被结束了（解不开，预览停在一帧上）。
 * 只读每个顶层盒子的头（十几个盒子、每个 16 字节），打开旧工程时复用代理照样便宜。不是 MP4 / 读不了返回 false（交给调用方原来的校验）。
 * 2026-12-11 在开发机的代理缓存里扫到一个 20MB 没有 moov 的代理，一直被当成好的复用。
 * 自检：tmp-audit/proxy-truncated-test.mjs
 */
export function mp4Truncated(path: string): boolean {
  if (!/\.(mp4|m4v|mov)$/i.test(path)) return false
  let fd = -1
  try {
    fd = openSync(path, 'r')
    const size = fstatSync(fd).size
    const head = Buffer.alloc(16)
    let at = 0
    for (let i = 0; i < 16 && at + 8 <= size; i += 1) {
      if (readSync(fd, head, 0, 16, at) < 8) return false
      let boxSize = head.readUInt32BE(0)
      const type = head.toString('latin1', 4, 8)
      if (boxSize === 1) boxSize = Number(head.readBigUInt64BE(8))
      else if (boxSize === 0) boxSize = size - at
      if (type === 'moov') return false
      // mdat 后面还可能有 moov（没挪到文件头的普通 MP4）：跳过数据接着找，只读盒子头
      if (!/^[a-z0-9 ]{4}$/i.test(type) || boxSize < 8) return false
      at += boxSize
    }
    // 盒子一路走到（或越过）文件末尾也没见到 moov：文件在盒子中间断了
    return at >= size
  } catch {
    return false
  } finally {
    if (fd >= 0) closeSync(fd)
  }
}
