import { readFileSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { ORAL_H, ORAL_W, type LipShot } from '../../../../../packages/preview-engine/src/lipData'

// One time-ordered table for a single tracking segment. No source face pixels.
// KBMR | version | frame count | sha256(mesh) | [t, aperture, shift x/y, tilt, contour, RGBA]...
const scalars = 5 + 33 * 2
const stride = scalars * 4 + ORAL_H * ORAL_W * 4
const offset = 44
export function loadLipGuide(path: string, mesh: string): LipShot[] {
  if (!/\.kblipref$/i.test(path) || statSync(path).size > offset + 360 * stride) throw Error('口型参考文件无效')
  const data = readFileSync(path)
  if (data.byteLength < offset || data.toString('ascii', 0, 4) !== 'KBMR' || data.readUInt32LE(4) !== 1)
    throw Error('口型参考版本不匹配')
  const count = data.readUInt32LE(8)
  if (!count || data.length !== offset + count * stride) throw Error('参考动作不完整')
  const hash = createHash('sha256').update(readFileSync(mesh)).digest()
  if (!hash.equals(data.subarray(12, offset))) throw Error('口型参考与五官定位不匹配，请重新生成参考或关闭发音连贯度')
  const shots: LipShot[] = []
  for (let n = 0; n < count; n++) {
    const i = offset + n * stride
    const row = Float32Array.from({length:scalars}, (_, k) => data.readFloatLE(i + 4*k))
    if (row[0] < 0 || (n && row[0] <= shots[n-1].time) || !row.every((v,k) => Number.isFinite(v) && (!k || Math.abs(v) <= 1.5)))
      throw Error('参考动作坐标或时间无效')
    shots.push({time:row[0],gap:row[1],width:0,yaw:0,pitch:0,travel:row.slice(2,5),
      contour:row.slice(5),pixels:Uint8Array.from(data.subarray(i + scalars*4, i + stride))})
  }
  return shots
}
