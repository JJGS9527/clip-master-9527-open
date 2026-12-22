import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { writeFileSync, readFileSync } from 'node:fs'

const src = fileURLToPath(new URL('.', import.meta.url))
const sdk = join(src, '../../docs/GSmotion-2.0')
const outfile = join(sdk,'gsmotion.cjs')
await build({ entryPoints: [join(src, 'cli.ts')], bundle: true, outfile, platform: 'node', target: 'node22', minify: true,
  legalComments: 'inline', banner: { js: '// GSmotion 2.0 | Node.js 22+ | Zod + fflate, see THIRD-PARTY.txt' } })
execFileSync(process.execPath, [outfile, 'schema', join(sdk,'schema')], { stdio: 'inherit', windowsHide: true })
writeFileSync(join(sdk,'THIRD-PARTY.txt'), ['zod','fflate','@jitl/quickjs-ffi-types','@jitl/quickjs-singlefile-browser-release-sync','quickjs-emscripten-core'].map(name => name + '\n' +
  readFileSync(join(src,'../../node_modules',name,'LICENSE'), 'utf8')).join('\n\n'))

await build({entryPoints:[join(src,'verify-independent.ts')],bundle:true,outfile:join(sdk,'verify.mjs'),platform:'node',format:'esm',target:'node22',minify:true,
 banner:{js:"import {createRequire as requireFactory} from 'node:module';const require=requireFactory(import.meta.url);"}})
