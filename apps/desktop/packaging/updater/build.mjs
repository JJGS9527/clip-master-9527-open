import { spawnSync } from 'node:child_process'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const { product, edition, modulus, exponent } = JSON.parse(
  readFileSync(resolve(here, '../../src/main/updates/trust.json'), 'utf8')
)
if (
  !['open', 'pro'].includes(edition) ||
  product !== (edition === 'open' ? 'ClipMaster9527Open' : 'ClipMaster9527') ||
  !/^[A-Za-z0-9+/]{512}$/.test(modulus) ||
  exponent !== 'AQAB'
)
  throw new Error('Invalid update public key')
const out = resolve(here, '../../out/updater')
mkdirSync(out, { recursive: true })
const key = join(out, 'ReleaseKey.cs')
writeFileSync(
  key,
  `internal static class ReleaseKey {
  public const string Product = "${product}";
  public const string Edition = "${edition}";
  public const string Modulus = "${modulus}";
}`
)
const compiler = join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe')
const result = spawnSync(
  compiler,
  [
    '/nologo',
    '/optimize+',
    '/target:winexe',
    '/platform:x64',
    '/codepage:65001',
    '/r:System.Web.Extensions.dll',
    '/r:System.Windows.Forms.dll',
    '/r:System.Drawing.dll',
    '/out:' + join(out, product + 'Updater.exe'),
    key,
    join(here, 'Package.cs'),
    join(here, 'Transaction.cs'),
    join(here, 'Program.cs')
  ],
  { stdio: 'inherit', windowsHide: true }
)
if (result.error) throw result.error
if (result.status !== 0) process.exit(1)
