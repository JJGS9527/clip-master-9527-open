// SPDX-License-Identifier: GPL-3.0-only
import { readFileSync, readdirSync, lstatSync } from 'node:fs'
import { join } from 'node:path'
import { zipSync } from 'fflate'
import { decodeGsArchive } from '../../apps/desktop/src/main/gsArchive'

export { decodeGsArchive }

export function pack(dir: string): Buffer {
  if (!lstatSync(dir).isDirectory()) throw Error('输入必须是普通目录')
  const files: Record<string,Uint8Array> = Object.create(null)
  function visit(prefix = '') {
    for (const entry of readdirSync(join(dir, prefix), { withFileTypes: true }).sort((a,b) => a.name < b.name ? -1 : 1)) {
      const name = prefix + entry.name
      if (entry.isDirectory() && !prefix) {
        if (!['AI','Design','Scenes','Preview','License','Drawing','Motion','Camera','Layout','Components','Shaders','3D','Assets','Typography','Audio'].includes(name)) throw Error('不支持的目录 ' + name)
        visit(name + '/')
      } else {
        if (!entry.isFile() || !/^[a-zA-Z0-9/._-]+$/.test(name)) throw Error('不支持的文件 ' + name)
        const file = join(dir, name)
        if (lstatSync(file).size > 12 * 1024 * 1024) throw Error('文件过大 ' + name)
        files[name] = readFileSync(file)
      }
    }
  }
  visit()
  const bytes = Buffer.from(zipSync(files, { level: 6, mtime: new Date(2025, 0, 1) }))
  decodeGsArchive(bytes)
  return bytes
}
