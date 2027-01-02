// SPDX-License-Identifier: GPL-3.0-only
// Generate the public contract from the Open edition, even when the editor is offline.
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const root = fileURLToPath(new URL('../', import.meta.url))
const output = resolve(root, 'codex-plugins/clip-master/server/tools.json')
const require = createRequire(import.meta.url)
const { buildSync } = require('esbuild')
const bundled = buildSync({
  entryPoints: [resolve(root, 'apps/desktop/src/shared/mcp.ts')],
  tsconfig: resolve(root, 'apps/desktop/tsconfig.web.json'),
  write: false, bundle: true, platform: 'node', format: 'cjs', target: 'node22'
})
const mod = { exports: {} }
new Function('module', 'exports', 'require', bundled.outputFiles[0].text)(mod, mod.exports, require)
const registry = new Map(mod.exports.buildMcpToolList('all', false).map(t => [t.name, t]))
// A new editor operation never becomes available in Codex implicitly.
const read = [
  'check_environment', 'list_local_models', 'get_agent_access',
  'app_status', 'read_timeline', 'list_assets', 'get_transcript', 'find_retakes',
  'check_timeline_health', 'capture_preview', 'list_packaging', 'describe_effect',
  'get_cover', 'render_cover', 'wait_job', 'list_param_keyframes', 'describe_clip_timing'
]
const add = ['install_model', 'set_agent_access', 'import_media', 'add_subtitle', 'add_effect', 'add_motion', 'add_transition', 'add_sticker',
  'open_editor_panel', 'plan_dashan_film', 'make_dashan_2d']
const change = [
  'new_project', 'open_project', 'save_project', 'undo', 'redo', 'set_project_format',
  'place_asset', 'transcribe_media', 'apply_cut_ranges', 'auto_rough_cut', 'split_clip',
  'trim_clip', 'move_clip', 'delete_clip', 'set_clip_props', 'rename_timeline',
  'edit_subtitle_text', 'add_subtitles_from_transcript', 'style_subtitles', 'emphasize_keywords',
  'auto_cover', 'edit_cover', 'place_cover_layers', 'export_video', 'ensure_timeline', 'edit_track', 'smart_pause_cut',
  'apply_matting', 'timeline_elements', 'scene_elements', 'graphic_element', 'set_packaging_params',
  'set_param_keyframes', 'set_volume_keyframes'
]
const descriptions = {
  smart_pause_cut: '分析口播停顿和重复。先返回分析清单，核对后再用相同的 timelineId、clipId、analysisId 和 apply:true 执行。可撤销。',
  apply_matting: '处理指定时间线内已添加的 fx-auto-matte 抠像范围，默认遵循 AI 剪辑设置。先核对范围和算法。',
  ensure_timeline: '按名称查找或新建时间线，取回 timelineId。后续素材和字幕沿用该 ID。',
  set_clip_props: '修改指定片段的显隐、声音、缩放、位移和旋转。已启用关键帧时按播放头位置写入，修改前先核对目标帧。',
  app_status: '读取已连接版本的当前工程、活动时间线、帧率和未保存状态。编辑前先核对目标。多版本同时运行时请用 connect_editor 选定版本。',
  wait_job: '等待已启动的长任务并读取结果。返回 running 和 jobId 时继续等待，不要重发编辑或导出。',
  import_media: '将用户指定的本机视频、音频或图片导入素材库，返回 assetId。不会直接添加到时间线。',
  list_assets: '读取素材库中的素材 ID、名称、类型、时长和转写状态，可按文件夹、类型和名称过滤。',
  find_retakes: '只检测重说和口误，报告候选项及风险，不会执行剪切。核对转写和上下文后再使用 apply_cut_ranges。',
  add_effect: '给片段添加视频效果。先用 list_packaging 查找 ID，用 describe_effect 核对参数。',
  place_asset: '将素材库中的素材放上时间线，先核对目标轨道、起点、时长与覆盖方式。',
  move_clip: '将片段移动到指定时间线位置，可换轨。目标被占用时不会移动，请先回读轨道。',
  get_cover: '读取封面尺寸、图层、文字、预设和图像占位信息，修改前先核对目标图层的 key。',
  edit_cover: '只更新现有封面图层。传 ops 数组，每项用 op=update、key 和 patch。可改文字 text，或用当前工程的 clip、composite、asset 替换图片。会打开封面编辑器。',
  get_transcript: '读取素材的词级转写和时间戳。先核对内容和语种，再判断重说与停顿。',
  auto_rough_cut: '按口播转写和参数粗剪时间线，会改变片段边界和排列。先保留工程副本。',
  auto_cover: '在当前工程中规划、应用、修改或保存封面。保存会写入本机文件。',
  export_video: '渲染并写入本机视频文件。先核对工程、封面、输出目录与同名文件。按要求填写纯文字发布文案。长任务使用 wait_job，不触发上传。'
}
const names = [...read, ...add, ...change]
assert.equal(new Set(names).size, names.length)
const tools = names.map(name => {
  const tool = registry.get(name)
  assert.ok(tool, 'Missing ClipMaster tool ' + name)
  const inputSchema = structuredClone(tool.inputSchema)
  if (name === 'save_project') inputSchema.properties.path.description = '可选的完整工程另存路径，扩展名 .jjgs9527。'
  if (name === 'plan_dashan_film') {
    const shots = inputSchema.properties.shots
    shots.minItems = 1
    shots.maxItems = 180
    shots.items.additionalProperties = false
  }
  if (name === 'find_retakes') {
    for (const key of ['include', 'includeHigh', 'apply']) delete inputSchema.properties[key]
  }
  if (name === 'apply_cut_ranges') delete inputSchema.properties.force
  if (name === 'edit_cover') {
    inputSchema.properties.ops = {
      type: 'array', minItems: 1, maxItems: 40,
      items: {
        type: 'object', required: ['op', 'key', 'patch'], additionalProperties: false,
        properties: {
          op: { type: 'string', enum: ['update'] }, key: { type: 'string' },
          patch: {
            type: 'object', additionalProperties: false,
            properties: {
              text: { type: 'string' }, source: { type: 'string', enum: ['clip', 'composite', 'asset'] },
              timeSec: { type: 'number' }, clipId: { type: 'string' }, assetId: { type: 'string' }
            }
          }
        }
      }
    }
  }
  // Keep the editor’s pre-export checks on.
  if (name === 'export_video') {
    for (const key of ['force', 'skipVerify', 'skipCover', 'skipComponentReview']) delete inputSchema.properties[key]
  }
  inputSchema.additionalProperties = false
  const description = descriptions[name] || tool.description.split('\n')[0]
  return { name, description, inputSchema, annotations: {
    readOnlyHint: read.includes(name), destructiveHint: change.includes(name), openWorldHint: name === 'install_model'
  } }
})
const json = JSON.stringify(tools, null, 2) + '\n'
if (process.argv.includes('--check')) {
  assert.ok(readFileSync(output, 'utf8').replaceAll('\r\n', '\n') === json, 'Rebuild the Codex tool schemas')
} else writeFileSync(output, json)
console.log('ClipMaster Codex · ' + tools.length + ' editor tools')
