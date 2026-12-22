/**
 * 「方块人」要走 Blender（make_icecube_talk），别用 MG 场景画。
 *
 * 2026-11-15 的两次对话：用户说「使用 blender 方块人」「使用透明背景的方块人」，模型两次都先用 write_mg_scene
 * 拿 SVG / div 拼了个方块人（一次还把场景起名「Blender 方块人」），用户第二次明说「使用 blender 的插件去渲染，角色不是 mg 动画编写的」才改。
 * 原因之一是 make_icecube_talk 不在默认工具清单里、search_tools 又搜不到（已修），之二是 MG 技能里有现成的方块机器人示例，模型顺手就画了。
 *
 * 这里在 write_mg_scene / compose_mg_scene 执行前查一次：用户提过方块人 / Blender、场景名字或说明里画的是方块人、
 * 这个会话还没用 make_icecube_talk 出过角色、用户也没说要 MG 画的方块人 → 不保存，告诉模型该用哪个工具。一轮只拦一次。
 */
import type { AgentChatMessage } from '../../../shared/agentChat'
import type { ToolDialogLine } from './toolSession'

/** 用户话里的方块人 / Blender 角色 */
export const CUBE_WORDS_RE = /方块人|方块角色|方块小人|方块主播|minecraft|我的世界|blender|ice\s?cube/i
/** 场景里画的是方块人 */
const CUBE_SCENE_RE = /方块人|方块角色|方块小人|方块主播|minecraft|cube\s?(man|guy|person|character)|block\s?(man|character)/i
/** 用户明说要 MG / 代码画的方块人 */
const MG_CUBE_OK_RE = /(mg|代码|svg|二维|2d|手绘|网页|动画编写|动画画).{0,6}(的)?方块人|方块人.{0,4}(用|是|做成)?\s*(mg|代码|svg|二维|2d)/i

const MG_TOOLS: ReadonlySet<string> = new Set(['write_mg_scene', 'compose_mg_scene'])

function landed(history: ReadonlyArray<AgentChatMessage>, tool: string): boolean {
  const ids = new Set<string>()
  for (const message of history) {
    if (message.role === 'assistant') for (const call of message.toolCalls ?? []) if (call.name === tool) ids.add(call.id)
    if (message.role === 'tool' && message.toolCallId && ids.has(message.toolCallId) && !/"ok"\s*:\s*false/.test(message.content.slice(0, 400))) return true
  }
  return false
}

export function cubeMgBlock(
  name: string,
  rawArgs: string,
  dialog: ReadonlyArray<ToolDialogLine>,
  history: ReadonlyArray<AgentChatMessage>,
  /** 「方块人口播」实验功能关着时的提示语（开着传空串）；由调用方取，这个文件不碰设置 store（自检脚本在 node 里直接加载它） */
  offMessage = ''
): string | null {
  if (!MG_TOOLS.has(name)) return null
  const said = dialog
    .filter((line) => line.role === 'user')
    .map((line) => line.text)
    .join('\n')
  if (!CUBE_WORDS_RE.test(said) || MG_CUBE_OK_RE.test(said)) return null
  let label = ''
  try {
    const args = JSON.parse(rawArgs || '{}') as { name?: unknown; notes?: unknown; spec?: unknown }
    label = [args.name, args.notes].filter((v) => typeof v === 'string').join(' ')
    if (!label && args.spec) label = JSON.stringify(args.spec).slice(0, 2000)
  } catch {
    return null
  }
  if (!CUBE_SCENE_RE.test(label) || landed(history, 'make_icecube_talk') || landed(history, 'make_character_talk')) return null
  // 没点名 Blender：用软件自带的方块人出镜，不用装 Blender
  if (!/blender|ice\s?cube/i.test(said)) {
    return JSON.stringify({
      ok: false,
      message:
        '没保存这个场景：它画的是方块人。方块人出镜用 make_character_talk（character: "block-female" / "block-male"，软件自带的方块人，不用 Blender，自动对口型、表情手势）：' +
        '先定稿配音（generate_voiceover）再 make_character_talk({ audioAssetId: 配音素材, character: "block-female" })，或者直接给 text 让它连配音一起做。' +
        'MG 场景只做素材 / 背景，里面不要画方块人。用户原话确实要 MG / 代码画的方块人，就再调一次这个工具（只拦这一次）。'
    })
  }
  const off = offMessage ? `（现在${offMessage}：先告诉用户打开，不要用 MG 代替）` : ''
  return JSON.stringify({
    ok: false,
    message:
      `没保存这个场景：它画的是方块人，但用户要的方块人是 Blender 真渲染的${off}。` +
      '角色用 make_icecube_talk 出：先定稿配音（generate_voiceover），再 make_icecube_talk({ audioAssetId: 配音素材, transparent: 要叠在版式 / 背景上就传 true })，' +
      '先拿一两句短配音试一条看造型（渲染每秒画面约 10 秒）。MG 场景只做素材 / 背景，里面不要画方块人。' +
      '用户原话确实要 MG / 代码画的方块人，就再调一次这个工具（只拦这一次）。'
  })
}
