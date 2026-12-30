// SPDX-License-Identifier: GPL-3.0-only
// Pixel test in Electron's real worker and compositing path. Requires WebGL2.
const { spawnSync } = require('node:child_process')
const { mkdtempSync, rmSync } = require('node:fs')
const { join, resolve } = require('node:path')
const { tmpdir } = require('node:os')
const assert = require('node:assert/strict')

if (!process.versions.electron) {
  const dir = mkdtempSync(join(tmpdir(), 'graphics-alpha-'))
  try {
    const env = { ...process.env, TEMP:dir, TMP:dir, TMPDIR:dir }
    delete env.NODE_OPTIONS
    delete env.ELECTRON_RUN_AS_NODE
    const run = spawnSync(require('electron'), [__filename, '--user-data-dir='+dir], {
      env, windowsHide:true, stdio:'inherit', timeout:60000
    })
    if (run.error) throw run.error
    process.exitCode = run.status ?? 1
  } finally {
    rmSync(dir, { recursive:true, force:true, maxRetries:4 })
  }
} else {
  const { app, BrowserWindow } = require('electron')
  const { buildSync } = require('esbuild')
  const root = resolve(__dirname, '..')
  const opts = { write:false, bundle:true, format:'iife', platform:'browser', target:'chrome140' }
  const libraries = buildSync({
    ...opts, minify:true,
    stdin: { contents:"import * as THREE from 'three'; self.THREE=THREE", resolveDir:root }
  }).outputFiles[0].text
  const graphics = buildSync({
    ...opts, globalName:'graphics',
    define:{ __KB_GRAPHICS_LIBS__: JSON.stringify(libraries) },
    entryPoints:[join(root, 'packages/preview-engine/src/graphicFrames.ts')]
  }).outputFiles[0].text

  async function exercise() {
    const store = new graphics.GraphicFrames()
    // Both shaders deliberately put non-zero RGB under zero alpha.
    const sources = {
      glsl: [
        '#version 300 es', 'precision highp float;', 'out vec4 frag;',
        'void main(){float a=gl_FragCoord.x<8.?0.:gl_FragCoord.x<16.?.5:1.;frag=vec4(0.,0.,1.,a);}'
      ].join('\n'),
      webgl2: 'function draw({gl}){gl.enable(gl.SCISSOR_TEST);for(let i=0;i<3;i++){gl.scissor(8*i,0,8,8);gl.clearColor(0,0,1,i/2);gl.clear(gl.COLOR_BUFFER_BIT)}gl.disable(gl.SCISSOR_TEST)}',
      canvas2d: 'function draw({ctx}){ctx.fillStyle="blue";for(let i=0;i<3;i++){ctx.globalAlpha=i/2;ctx.fillRect(8*i,0,8,8)}}',
      three: 'function draw({renderer}){renderer.setScissorTest(true);for(let i=0;i<3;i++){renderer.setScissor(8*i,0,8,8);renderer.setClearColor(0x0000ff,i/2);renderer.clear()}renderer.setScissorTest(false)}'
    }
    const rows = {}
    try {
      for (const [mode,source] of Object.entries(sources)) {
        const spec = {version:1, mode, source, controls:[]}
        const tests = []
        for (const frame of [0,8,1]) {
          await store.prepare(mode, spec, {width:24,height:8,time:frame/30,frame,fps:30,duration:1,progress:frame/30,params:{}}, () => true)
          const image = store.image(mode)
          const out = new OffscreenCanvas(24,8)
          const ctx = out.getContext('2d',{willReadFrequently:true})
          ctx.fillStyle = '#ff0000'
          ctx.fillRect(0,0,24,8)
          ctx.drawImage(image,0,0)
          tests.push([4,12,20].map(x => Array.from(ctx.getImageData(x,4,1,1).data)))
        }
        store.retain(new Set())
        if (store.image(mode)) throw Error('Image retained after releasing '+mode)
        rows[mode] = tests
      }
      return rows
    } finally {
      store.dispose()
    }
  }

  app.whenReady().then(async () => {
    const win = new BrowserWindow({show:false, webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}})
    await win.loadURL('data:text/html,<html><body></body></html>')
    const rows = await win.webContents.executeJavaScript(graphics+'\n;('+exercise.toString()+')()')
    const expected = [255,0,0,255, 127,0,128,255, 0,0,255,255]
    const failures = []
    for (const [mode, tests] of Object.entries(rows)) {
      console.log(mode, JSON.stringify(tests[0]))
      if (tests.length!==3 || tests.some(samples => samples.flat().some((x,i) => Math.abs(x-expected[i])>2))) failures.push(mode)
    }
    assert.equal(Object.keys(rows).length,4)
    assert.deepEqual(failures, [], 'Transparent or translucent output changed the background in '+failures.join(', '))
    console.log('PASS 4 graphics modes × 3 seeks × 3 opacity levels')
    win.destroy()
    app.exit(0)
  }).catch(error => {
    console.error(error)
    app.exit(1)
  })
}
