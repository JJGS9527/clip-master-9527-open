import { buildSync } from 'esbuild'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, externalizeDepsPlugin, type ElectronViteConfig } from 'electron-vite'
import type { Plugin } from 'vite'
import { scanHardcodedPaths } from './packaging/check-hardcoded-paths.mjs'
import { formatVersionLabel } from './src/shared/versionLabel'
import { compileDouyinBridge } from './packaging/douyinBridge'

const packages = {
  '@kb/project-schema': resolve(__dirname, '../../packages/project-schema/src/index.ts'),
  '@kb/composition-graph': resolve(__dirname, '../../packages/composition-graph/src/index.ts'),
  '@kb/preview-engine': resolve(__dirname, '../../packages/preview-engine/src/index.ts'),
  '@kb/export-ffmpeg': resolve(__dirname, '../../packages/export-ffmpeg/src/index.ts'),
  '@kb/export-frames': resolve(__dirname, '../../packages/export-frames/src/index.ts'),
  '@kb/frame-source': resolve(__dirname, '../../packages/frame-source/src/index.ts'),
  '@kb/plugin-sdk': resolve(__dirname, '../../packages/plugin-sdk/src/index.ts')
}

const bundleWorkspace = externalizeDepsPlugin({
  exclude: [
    'ws',
    '@kb/project-schema',
    '@kb/composition-graph',
    '@kb/preview-engine',
    '@kb/export-ffmpeg',
    '@kb/export-frames',
    '@kb/frame-source',
    '@kb/plugin-sdk'
  ]
})

function buildInfoPlugin(info: Record<string, unknown>): Plugin {
  return {
    name: 'kb-build-info',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'build-info.json', source: `${JSON.stringify(info, null, 2)}\n` })
    }
  }
}

/** 构建日期 YYMMDD（两位年 + 月 + 日），注入成 __KB_BUILD_DATE__ 供版本号显示。 */
function buildDateStamp(): string {
  const d = new Date()
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${String(d.getFullYear()).slice(-2)}${pad(d.getMonth() + 1)}${pad(d.getDate())}`
}

// 将独立的 MG 渲染进程与本次构建配对。
function mgWorkerHash(): string {
  return createHash('sha256').update(readFileSync(resolve(__dirname, 'resources/mg/worker.cjs'))).digest('hex')
}

export default defineConfig(({ command, mode }): ElectronViteConfig => {
  const dev = command === 'serve' || (mode === 'codex-panel' && process.env.KB_OPEN_CODEX_PANEL === '1')
  const buildDate = buildDateStamp()
  const bridge = compileDouyinBridge(__dirname)
  const appVersion = String((JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf8')) as { version?: string }).version ?? '')
  const define = {
    __KB_DEV__: JSON.stringify(dev),
    __KB_APP_VERSION__: JSON.stringify(appVersion),
    // 构建日期 YYMMDD：对外版本号显示成「年月日-完整版本号」（如 261213-0.1.1）用，dev 下是启动日期
    __KB_BUILD_DATE__: JSON.stringify(buildDate),
    // MG worker.cjs 的 sha256：主进程启动前校验 worker 完整性（见 main/mgScene.ts）
    __KB_MG_WORKER_SHA256__: JSON.stringify(mgWorkerHash())
  }
  return {
    main: {
      define: { ...define, 'process.env.WS_NO_BUFFER_UTIL': 'true', 'process.env.WS_NO_UTF_8_VALIDATE': 'true', __KB_DOUYIN_BRIDGE_SHA256__: JSON.stringify(bridge.sha) },
      plugins: [
        bundleWorkspace,
        ...(bridge.plugin ? [bridge.plugin] : []),
        // version / versionLabel：打包时 packaging/check-version.mjs 核对界面显示的版本号是不是 package.json 的完整版本
        buildInfoPlugin({ edition: 'open', builtAt: new Date().toISOString(), version: appVersion, versionLabel: formatVersionLabel(buildDate, appVersion) }),
        {
          name: 'check-main-paths',
          generateBundle(_options, bundle) {
            for (const entry of Object.values(bundle)) {
              if (entry.type !== 'chunk') continue
              const problems = scanHardcodedPaths(entry.code, 'out/main/' + entry.fileName)
              if (problems.length) this.error(problems.join('\n'))
            }
          }
        } satisfies Plugin
      ],
      resolve: { alias: packages }
    },
    preload: {
      define,
      plugins: [bundleWorkspace],
      resolve: { alias: packages }
    },
    renderer: {
      server: { host: 'localhost', port: 5178, strictPort: true },
      // Graphics workers have opaque origins and no module/network access. Bundle local libraries once.
      define: {
        ...define,
        __KB_GRAPHICS_LIBS__: JSON.stringify(buildSync({
          stdin: { contents: "import * as THREE from 'three'; import Matter from 'matter-js'; self.THREE=THREE; self.Matter=Matter", resolveDir: __dirname },
          write: false, bundle: true, minify: true, format: 'iife', platform: 'browser', target: 'chrome140'
        }).outputFiles[0].text)
      },
      resolve: {
        alias: {
          '@': resolve(__dirname, 'src/renderer/src'),
          ...packages
        }
      },
      /**
       * opencv.js 只在 OpenCV Worker 里引用（lib/cv/cvWorker.ts），开发服务器启动时扫不到它；
       * 第一次跟踪时才发现新依赖 → 重新预构建 → 整页刷新，没存的工程就没了。提前声明。
       */
      optimizeDeps: { include: ['@techstark/opencv-js'] },
      /**
       * index.html（编辑器）+ live.html（AI 剪辑直播导播台和纯净输出）+ publish.html（实验功能「自动发布」的控制窗口，
       * 只带 React 和发布表单）+ preedit.html（「剪辑前先出效果图」的效果预览窗口：按时间排的真实效果图、
       * 逐张写修改意见、确认方案，也只带 React）。
       */
      build: {
        rollupOptions: {
          input: {
            index: resolve(__dirname, 'src/renderer/index.html'),
            live: resolve(__dirname, 'src/renderer/live.html'),
            accounts: resolve(__dirname, 'src/renderer/accounts.html'),
            publish: resolve(__dirname, 'src/renderer/publish.html'),
            preedit: resolve(__dirname, 'src/renderer/preedit.html'),
            // 实验功能「快捷工作流」的窗口：节点链、任务表、进度，只带 React
            flow: resolve(__dirname, 'src/renderer/flow.html'),
            // 实验功能「抖音助手」的窗口：抖音面板 + 自己的 AI 对话框，只带 React（不加载编辑器包）
            douyin: resolve(__dirname, 'src/renderer/douyin.html')
          }
        }
      },
      plugins: [react()]
    }
  }
})
