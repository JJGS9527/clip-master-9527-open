import { copyFileSync, existsSync, linkSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, utimesSync } from 'node:fs'
import type { BigIntStats } from 'node:fs'
import { join } from 'node:path'

export type LibSeedResult = {
  /** 新建 / 换成硬链接的文件数（同一个盘上，瞬间完成、不占双份空间） */
  linked: number
  /** 跨盘建不了硬链接，复制过去的文件数 */
  copied: number
  /** 已经是最新的，没动 */
  kept: number
  /** 换不掉 / 铺不进去的文件数 */
  failed: number
  /** 最多 5 条失败示例 */
  failures: string[]
  /** 整个过程中途抛出的错误（比如种子目录读不了）；单个文件的失败只记在 failed 里 */
  error?: unknown
  ms: number
}

/** 修改时间允许的误差：FAT / exFAT 只精确到 2 秒，复制后回写时间也可能有舍入 */
const MTIME_SLACK_MS = 2000

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/**
 * 把安装包自带的引擎（`resources\库`）铺进常驻库目录。
 *
 * 按文件做：目录照建，文件优先硬链接，建不了（跨盘）才复制。库里已经有的文件：
 * - 就是种子那个文件（硬链接）→ 不动；
 * - 跨盘复制过来的、大小和修改时间都对得上 → 不动；
 * - 同一个盘上但不是种子那个文件 → 换成指向种子的硬链接。升级重装后安装目录里是一批新文件，
 *   库里还链着旧版那批：内容哪怕没变，不换的话旧文件就一直占着一份空间（引擎有 1 GB 多）；
 * - 内容对不上（安装包里的引擎升级了）→ 换成新的。
 *
 * 换文件是「先在旁边备好、再改名盖过去」：正在被占用的文件（引擎正在跑）盖不掉，旧文件原样留着 ——
 * 内容没变就算了，变了记一笔失败、下次启动再换。不会出现「旧的删了、新的没放上」。
 * 库里不在种子里的东西（用户下载的模型）一律不碰。
 *
 * 纯文件操作、不依赖 electron —— 这一段在除开发机以外的每台机器上都要跑，要能单独测。
 */
export function seedLib(seed: string, lib: string): LibSeedResult {
  const started = Date.now()
  const result: LibSeedResult = { linked: 0, copied: 0, kept: 0, failed: 0, failures: [], ms: 0 }
  const fail = (path: string, why: string): void => {
    result.failed += 1
    if (result.failures.length < 5) result.failures.push(`${path}（${why}）`)
  }
  /** 把 src 放到 to（to 事先不存在）：能链就链，链不了就复制并回写修改时间。返回放成了什么 */
  const place = (src: string, to: string, want: BigIntStats, allowCopy: boolean): 'linked' | 'copied' | null => {
    try {
      linkSync(src, to)
      return 'linked'
    } catch {
      if (!allowCopy) return null
      copyFileSync(src, to)
      // 复制出来的文件修改时间是「现在」，改回和种子一致，下次启动才认得出「已经是最新的」
      utimesSync(to, want.atime, want.mtime)
      return 'copied'
    }
  }
  const walk = (from: string, to: string): void => {
    mkdirSync(to, { recursive: true })
    for (const entry of readdirSync(from, { withFileTypes: true })) {
      const src = join(from, entry.name)
      const dst = join(to, entry.name)
      if (entry.isDirectory()) {
        walk(src, dst)
        continue
      }
      if (!entry.isFile()) continue
      // bigint：NTFS 的文件号是 64 位，转成 number 会丢精度，比不准是不是同一个文件
      const want = statSync(src, { bigint: true })
      if (!existsSync(dst)) {
        try {
          const how = place(src, dst, want, true)
          if (how) result[how] += 1
        } catch (error) {
          fail(dst, message(error))
        }
        continue
      }
      const have = statSync(dst, { bigint: true })
      if (have.dev === want.dev && have.ino === want.ino) {
        result.kept += 1
        continue
      }
      const sameContent = have.size === want.size && Math.abs(Number(have.mtimeMs - want.mtimeMs)) < MTIME_SLACK_MS
      if (sameContent && have.dev !== want.dev) {
        result.kept += 1
        continue
      }
      // 要换：先在旁边备好，再一步改名盖过去
      const tmp = `${dst}.kbseed`
      let how: 'linked' | 'copied' | null
      try {
        rmSync(tmp, { force: true })
        // 内容一样、只是想省空间时，建不了硬链接就算了，没必要再复制一遍
        how = place(src, tmp, want, !sameContent)
      } catch (error) {
        rmSync(tmp, { force: true })
        fail(dst, message(error))
        continue
      }
      if (!how) {
        result.kept += 1
        continue
      }
      try {
        renameSync(tmp, dst)
        result[how] += 1
      } catch {
        rmSync(tmp, { force: true })
        if (sameContent) result.kept += 1
        else fail(dst, '占用中，下次启动再换')
      }
    }
  }
  try {
    walk(seed, lib)
  } catch (error) {
    result.error = error
  }
  result.ms = Date.now() - started
  return result
}
