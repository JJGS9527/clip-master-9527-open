// Rebuild developer-facing validators. Does not import or install a style.
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
const root=fileURLToPath(new URL('.',import.meta.url))
const out=join(root,'../../docs/GSmotion-2.0-风格2.3')
await build({entryPoints:[join(root,'editorial-replay.ts')],bundle:true,outfile:join(out,'replay.mjs'),platform:'node',format:'esm',target:'node22',minify:true,legalComments:'inline',
  banner:{js:"import {createRequire as requireFactory} from 'node:module';const require=requireFactory(import.meta.url);"}})
