/**
 * make_reel_scene：从零搭一段图文片场景。引擎是 resources/mg/kit/reel.js，做成一个 MG 场景
 * （之后 preview_mg_scene / render_mg_scene 照常用），这里负责：
 *
 * - 校验镜头表：底 / 运镜 / 元件 / 层 / 入场 / 过渡 / 构图 / 字型 / 组的名字（中文名也认），时长口径；
 * - 排版（reelFrames.ts）：一镜 = 一张大画布上的几组（groups），每组按构图摆、按真宽量字（放不下先折行再缩字），
 *   几组摆在画布上不同的地方、镜头按旁白摇过去；横屏竖屏各一套摆法；没写底就配真实材质照片；
 * - 人脸检测（主进程 YuNet）：贴纸、照片底里的脸在哪；
 * - **排版检查**（渲染层里跑同一份引擎，模拟每一拍镜头落点）：切字、压脸、字叠字直接退回、一处都不落地；
 * - 素材名 → assetId → kb-media 地址（和 write_mg_scene 同一条路，素材搬家也不会断）；
 * - 保存场景 → 抽几帧看一眼 → 把引擎排好的镜头表报回来。
 *
 * 和 plan_reel_style / apply_reel_style 的分工：
 * - 那一对是「给**已经在时间线上的画面**叠图形层」——各层各自为政，做不出父子和遮挡；
 * - 这一个是「从零搭一段」——有真正的五层（底 ×0.35 / 中景 ×1 / 前景 ×1.7 / 遮挡层 ×2.2 / 前景道具 ×3）
 *   和前景遮挡、景深，镜头跟着元件推 / 摇，前后两镜合成连续过渡。参考片那种「前景的云遮住中景的物件」「台灯虚着从镜头前掠过」只有它做得到。
 */

import type { AgentImagePart } from '../../../shared/agentChat'
import {
  REEL_ANIMS,
  REEL_CAM_EXTRAS,
  REEL_COLOR_NAMES,
  REEL_PHRASE_INS,
  REEL_SHAPES,
  REEL_SYMBOLS,
  isReelColor,
  REEL_SCREEN_DEVICES,
  REEL_TRANS_DIRS,
  resolveReelAnim,
  resolveReelScreenDevice,
  resolveReelTransDir,
  REEL_BGS,
  REEL_CAMS,
  REEL_COMPS,
  REEL_ENTERS,
  REEL_EXITS,
  REEL_FOCUS,
  REEL_FOCUS_EASES,
  REEL_FRAMES,
  REEL_IDLES,
  REEL_BOARD,
  REEL_ITEM_FIELDS,
  REEL_KOMA,
  REEL_LAYERS,
  REEL_MARK_STYLES,
  REEL_MATERIAL_BGS,
  REEL_PLACES,
  REEL_PROGRAM_BGS,
  REEL_RAIN_KINDS,
  REEL_SCENE_LOOKS,
  REEL_VIEWS,
  REEL_SFX_MODES,
  REEL_SHOT_SEC,
  REEL_SPIN_DEG,
  REEL_TITLE_FACES,
  REEL_TRANS,
  REEL_TREATS,
  REEL_WHIP_DIRS,
  reelSceneHtml,
  resolveReelBg,
  resolveReelCam,
  resolveReelComp,
  resolveReelEnter,
  resolveReelExit,
  resolveReelFocusEase,
  resolveReelFrame,
  resolveReelIdle,
  resolveReelLayer,
  resolveReelPlace,
  resolveReelSceneLook,
  resolveReelTitleFace,
  resolveReelTrans,
  resolveReelTreat,
  resolveReelView,
  resolveReelWhipDir,
  REEL_STICKER_FIELDS,
  REEL_BG_FIELDS,
  REEL_OVERLAY_FIELDS
} from '../../../shared/reelScene'
import { autoEnters, autoShotSec, autoTransitions, contentSeed, frameLine, frameName, GROUP_STEP, groupSec, layoutBoards, type BoardIssue, type FrameNote, type GroupMeta } from './reelFrames'
import { reelEngine, type ReelEngine } from './reelEngine'
import type { FaceBox } from '../../../shared/faceDetect'
import { getTimeline, type Project } from '@kb/project-schema'
import { subtitleBand } from '@kb/preview-engine'
import type { StickerCutoutResult } from '../../../shared/stickerCutout'
import { renameItemAssets, v7BgAssets, v7BgErrors, v7ItemAssets, v7ItemErrors, v7OverlayErrors } from './reelVox7'
import { applyReelMattes } from './reelMatte'
import { toolEditor as useEditor } from '../store'
import type { AgentToolResult } from './agentTools'

export const REEL_SCENE_TOOL_NAMES: ReadonlySet<string> = new Set(['reel_scene_reference', 'make_reel_scene'])

export type ReelSceneToolDeps = {
  /** mgSceneTools 的 render_mg_scene（同一条落位 / 导入路径） */
  render: (args: Raw) => Promise<AgentToolResult>
  /**
   * 原话 → 时间线秒数（agentPlanTools 的 anchorQuotes，按词级转写；一组按顺序找）。
   * 「元件跟着旁白的词出现」用：say:"原话" 换成 delay。没接（离线）时 say 报错。
   */
  anchor?: (quotes: string[], opts: { afterSec?: number }) => Array<{ quote: string; startSec?: number; matched?: string; error?: string }>
}

type Raw = Record<string, unknown>

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined
const r2 = (v: number): number => Math.round(v * 100) / 100
const r3 = (v: number): number => Math.round(v * 1000) / 1000

// ── 手册 ────────────────────────────────────────────────────────────

function reference(): AgentToolResult {
  return json({
    ok: true,
    这是什么:
      '图文片的风格手册：从零搭一段「底 + 物件 + 大字」的图文片，横屏、竖屏都行（跟着工程画幅走，摆法分两套）。' +
      '**一镜 = 一张大画布**：几组东西（一组 = 一个主体 + 它的字）摆在画布上不同的地方，镜头按旁白在组之间摇过去 —— 构图的变化来自镜头怎么取景，不是每镜换一张海报。' +
      '有真正的分层父子和前景遮挡，视差按组的远近算（摇起来有纵深），**镜头连续**：镜头之间借画面里的东西过渡（前景划过、穿越物件、匹配剪、画中画、虚焦、推镜 / 甩镜…二十多种），' +
      '物件有二十多种入场、进场后自己会动（扇形展开、叠高、炸开、扫光…），景深 / 冲击震动 / 跳推，动画一拍二 —— ' +
      'EarnEdits / Vox / Instagram 那几套 AE 教程和参考片里的做法就是这样。',
    画幅:
      '横屏、竖屏都能剪，**跟着工程的画幅走**（width / height 不传就用工程的）；别为了图文片去改工程画幅（set_project_format 只在用户要求时用）。' +
      '程序按画幅用两套摆法：竖屏一组上下叠（大字 → 主体 → 标签），组和组之间多往下摇；横屏左右分（主体一边、字一栏），组和组之间多往右摇。',
    风格不是模板: {
      说明:
        '**风格是全片不变的一套规矩，构图是每一镜都要换的东西**。把七条参考片逐镜排开看：配色、字型、质感、节奏全片一致，' +
        '可同一条片子里几乎没有两个相邻镜头是同一个摆法 —— 满版场景配一行小字之后是俯拍桌面，再是字在人后、纯字海报、分屏、特写、照片卡……' +
        '每一镜都是「上面一行大字 + 中间一个物件」就是模板，不是风格。' +
        '教程里的变化又多半不是换海报，而是**一张大桌面上摆几组东西、镜头一组一组摇过去**，每一组的取景不一样（整组装下 / 推近 / 让开）。',
      全片不变的:
        '① 一个配色档（look），强调色只有一两个；② 大字两三种字型轮着用（见「字型」），同一种意思用同一种字（人名都用衬线、转折都用实心底块）；' +
        '③ 质感：一拍二、颗粒、统一调色、贴纸的模切边、真实的材质底；④ 节奏：镜头连续，过渡轮着换、硬切留几刀当重音；⑤ 音效档位',
      每镜要换的:
        '每组的构图（frame）、组摆在上一组的哪边（place）和取景（view）、主角在画面里的位置和大小（居中 / 偏一边 / 撑出画面 / 一群小的）、' +
        '大字的位置（上 / 下 / 角上 / 压在物件后 / 整屏）、底（不同的材质照片、场景照片轮着来）、这一镜多长（跟着话走）'
    },
    大画布: {
      说明:
        '一镜写 groups:[{ say, frame, items }, …]（一镜 2–4 组）：每组按自己的构图在一个画面大小的格子里摆好，几组一格一格往外排（隔 1.3 个画面），' +
        '镜头在旁白说到那一组（say）时摇过去、整组框住，组里的东西在镜头摇到时进场；摇得远会自动走得久一点，带运动模糊和一声轻的风声。' +
        '一镜只有一组的直接写 items 也行（整组取景）。',
      取景: REEL_VIEWS,
      方向: REEL_PLACES,
      远近:
        `z（0.6–1.5）是这一组离镜头多远：越大越近、摇起来走得越快；不写按组轮着给（${REEL_BOARD.zs.join(' / ')}）。` +
        `底在最远处（×${REEL_BOARD.bgZ}），遮挡层最近（×${REEL_BOARD.overZ}）—— 同一组一起走，组与组、组与底之间有纵深`,
      组的时间:
        'say:"原话"（要传 startSec）最准；不写按字数排（一组 2.2 秒起，后面的组多给 0.7 秒摇过去）；at = 这一组在这一镜第几秒开始、sec = 停多久。' +
        '镜头不写 d 就按组排出来的总长；写了 d 又没写每组的时间，按 d 等比压',
      组里的元件:
        'x / y 是这一组格子里的位置（0–1），不写程序按构图摆、按真宽量字（放不下先折行、再缩字）；delay / outAt 是相对这一组开始的秒；' +
        'mark / arrow 的 to / from 序号按这一组数；元件写 say 的按旁白算（不管是第几组）',
      写法: {
        竖屏: {
          groups: [
            { say: '一九九五年', frame: 'behind', items: [{ kind: 'title', text: '1995', face: 'serif' }, { kind: 'sticker', asset: 'jensen' }] },
            { say: '第一块显卡', frame: 'hero', items: [{ kind: 'sticker', asset: 'nv1' }, { kind: 'label', text: 'NV1 显卡' }] },
            { say: '只剩一个月的工资', place: 'down', view: 'tight', frame: 'type', items: [{ kind: 'title', text: '只剩|30 天', face: 'boxed' }] }
          ]
        },
        横屏: {
          groups: [
            { say: '台积电', frame: 'side', items: [{ kind: 'sticker', asset: 'fab' }, { kind: 'title', text: '台积电', face: 'flat' }, { kind: 'label', text: '代工了九成的高端芯片' }] },
            { say: '三星', frame: 'side', side: 'left', z: 1.1, items: [{ kind: 'sticker', asset: 'samsung' }, { kind: 'title', text: '三星', face: 'flat' }] },
            { say: '英特尔', place: 'downright', view: 'wide', frame: 'flatlay', items: [{ kind: 'sticker', asset: 'chipA' }, { kind: 'sticker', asset: 'chipB' }, { kind: 'band', text: '都在抢同一台光刻机' }] }
          ]
        }
      },
      老写法: '手写 x / y 超出 0–1（摆在画外，镜头一个个追过去）还认，但一镜几组用 groups 更省事：程序摆位置、量字、查排版，不会切字'
    },
    排版检查: {
      说明:
        '落地前程序用同一份引擎把镜头排一遍，**模拟每一拍镜头落稳的那一刻、停住的那段、每个元件进完场的那一刻**，按实测的外框查；镜头正在摇的那几帧不算。' +
        '贴纸和照片底里的人脸用人脸检测量出来（不是估的）。',
      退回: [
        '切字：字有一截在画框外（不是整个在、也不是整个出去）',
        '压脸：字 / 卡片盖在人脸上（贴纸里的脸、照片底里的大脸）',
        '字叠字：两段要读的字叠在一起',
        '放不下：缩到最小字号还超宽',
        '组没时间：一组开始得太晚，这一镜里留不出 1.2 秒',
        '全片都是程序画的底'
      ],
      只提醒: ['字压在主体（贴纸）中间一大块', '字伸进字幕带（画的时候会被挪上来）', '一半以上的镜头是程序画的底'],
      退回以后: '返回里写着第几镜第几组第几个元件、在第几秒、怎么改；一处都不落地，改好再调。最省事的改法通常是去掉手写的 x / y / size，让程序按构图摆'
    },
    构图: {
      清单: REEL_FRAMES,
      说明:
        '每组（或只有一组的镜头）写 frame（构图 key 或中文名），程序给**没写 x / y 的元件**摆位置（横竖屏两套、按真宽量字）；写了 x / y 的元件不动。' +
        '左右分栏 / 特写 / 满版 / 照片卡可以写 side:"left"|"right"，不写就和上一个反着来。' +
        '**不写 frame 也行**：程序按这一组的内容挑一个、不和上一组 / 上一镜重样（返回的「构图」里标「程序挑」）—— 但对题的构图只有你知道，最好自己写。' +
        '构图只管摆位置，不改运镜（镜头一律按组取景）。',
      怎么挑:
        '先想这句话**画面上是什么**，再选构图：交代地点 / 年代 → full 满版场景；第一次亮出一个东西 → hero / stage；一句判断 + 佐证 → low；' +
        '讲细节质感 → macro；人物登场 / 年份压场 → behind；三到七张钱 / 卡 / 票 → fan 扇形；几份文件层层盖住 → stack 叠放；围绕一个核心 → orbit 环绕；' +
        '一代接一代 / 从近到远 → depth 纵深；调查 / 证据链 → pinboard 调查板；App / 网页 / 新闻在屏幕里 → screen 设备主屏；素材很多、有一个主焦点 → collage 密集拼贴；' +
        '一堆同类整齐列举 → flatlay / grid；前后对比、价格变化 → split；老照片 / 截图 → card；转折、金句、换段 → type 纯字海报；数字 / 对比 / 因果 / 新闻 → recipe（配方自己排）'
    },
    字型: {
      清单: REEL_TITLE_FACES,
      说明:
        'title 写 face。一条片子挑两三种、按意思分工（参考片：Chanel 粗黑平涂 + 黑块白字，高跟鞋衬线 + 粗黑，法拉利衬线斜体 + 打字机 + 手写）。' +
        'boxed 的块色用 plate、border:true 块里加一圈虚线；手写 / 衬线 / 打字机默认没有粗描边（压在复杂的照片上时给 color 选对比强的颜色，或者垫一条 band）'
    },
    变化规矩: [
      '相邻两组 / 两镜的构图不一样（故意做排比除外：同一个东西连着换背景）',
      '同一个构图别超过全片的三分之一',
      '大字的位置轮着来：不要每组都在画面上方',
      '取景轮着来：整组装下（fit）、推近（tight）、让开一点（wide）；组摆的方向别每次一样',
      '时长跟着话走：一句短话 1.2–2 秒，要让人看清的 3–5 秒；不要每镜一样长（用 say 对齐旁白最准）',
      '底用真实的照片和材质，相邻两镜别同一种；程序画的底（纯色卡 / 光芒 / 波纹…）一条片子点一两镜就够',
      '过渡要多、要轮着来：相邻两个切点别用同一种，镜头连续的（推镜 / 甩镜 / 前景划过 / 虚焦）和物件参与的（穿越 / 匹配剪 / 画中画）为主，图形转场（切片 / 盖上 / 色块 / 万物生长…）穿插，硬切留几刀当节奏',
      '入场要轮着来：同一种入场别连着三个物件用；物件进场以后最好自己动（anim），一镜至少一个东西在动',
      '同一条片子的几个场景，构图顺序别一样'
    ],
    镜头语法: {
      镜头怎么动:
        '**跟着重点走，不是晃**。大画布上镜头按组走：旁白说到哪一组，镜头就摇到哪一组、整组框住（view 定推多近），落稳后还在极慢地推；' +
        '一组停得久（≥ 2.8 秒）会「推、停、再推」一档；镜头落稳时别的组整个在画面外面，不会被切半截。' +
        `一记约 ${REEL_FOCUS.dur} 秒、起步很快收尾很慢，摇得远走得久一点。不写 cam 就是 focus（聚焦跟拍）。` +
        '只写 items 的镜头当一组（整组取景）；手写 x / y 摆在画外的照老口径：按元件进场（delay）的先后一个个推过去，' +
        `一拍推近一档（最多 ${REEL_FOCUS.maxZoom}），目标往画面中心拉 ${REEL_FOCUS.center}`,
      视差:
        '大画布上视差按组的远近算：每组按 z 走（不写轮着给），底走得最慢、遮挡层最快 —— 镜头从一组摇到下一组时近的组掠过去、底慢慢移，有纵深。' +
        '同一组里的东西一起走（主体和它的字不会错开）',
      手写拍子:
        'cam.beats=[{ at 秒, to 元件序号(从 0 数) | { x, y }, zoom, dur, center, rot, ease }] 完全按你给的来；' +
        `ease：${REEL_FOCUS_EASES.map((e) => `${e.key} ${e.name}`).join(' / ')}。拍子之间可以重叠（上一拍没落稳下一拍就出发），动作是叠上去的`,
      不要抖: '默认没有任何抖动。wiggle（px@1080，教程里 5–10）只是成片最后一层极轻的手持感，默认 0；别拿它当运镜',
      一拍二: `动画是 15fps 放在 30 的容器里，每张画面停两帧（EarnEdits 合成直接设 16fps，Vox 那套 Posterize Time 16）。koma 默认 ${REEL_KOMA}，0 = 每帧都动`,
      运动模糊: `镜头动得快的那几张自动带运动模糊（快门 ${REEL_FOCUS.blur}，cam.blur 可调，0 = 关）`,
      一镜多久:
        `跟着话走：参考片一镜 1.5–6 秒不等（平均 3.5）。不写 d 时程序按屏幕上的字数和元件数给（一组 ${REEL_SHOT_SEC.min}–4.8 秒，几组的按组加起来），` +
        '要和旁白对齐就在镜头上写 say:"这一镜开头那句原话"、在组上写 say:"讲到这一组的那句"',
      镜头之间:
        '**讲解主打一个镜头连续**：两段素材之间要有衔接，不是一刀一刀硬切。引擎在过渡里把前后两镜一起画，所以能借画面里的东西接（见「过渡」和「过渡怎么挑」）：' +
        'pass 上一镜的物件当前景从镜头前扫过去、through 穿过一个物件的轮廓进到下一幕、match 下一个主体从上一个主体的位置和大小接上、' +
        'screen 上一镜缩进下一镜的电视 / 手机屏幕里再拉出来、defocus 失焦再对焦、push / whip 镜头运动带过去……' +
        '**不写 trans 程序会按内容轮着配**（返回的「过渡」里标「程序挑」）；对题的过渡只有你知道，讲到「穿过 / 进入」「变成」「在新闻上」「回忆」时自己写',
      大的衔接:
        'trans="push" 推镜穿越：上一镜最后 0.3 秒越推越快、在速度最快的那一帧切，这一镜从远处接着冲进来再落稳（EarnEdits 换段落就是这一下）；' +
        'trans="whip" 甩镜：上一镜同方向加速甩出，这一镜从画外甩进来、减速落位，带拖影；trans="spin" 旋转甩、trans="cloud" 穿云 —— 开场、换大段落、换地点',
      切点之后:
        '新镜头的主角很快进场（4–8 帧），但**怎么进场要轮着来**（见「入场」，二十多种）：物件掉落回弹 / 砸下 / 发牌 / 翻入 / 展开 / 摆入 / 冒出 / 由远及近 / 拍上 / 显影 / 碎片聚合，' +
        '大字砸下 / 逐词 / 逐字 / 擦出 / 虚入，或者早就在画面外、镜头摇过去才看见。不写 enter 程序按种类 / 构图 / 字型轮着配',
      物件自己:
        `**物件进场以后自己动**（anim，见「物件动画」）：钱扇形展开再收回、硬币一枚枚叠高、爆款炸开、logo 扫光、闹钟抖、车横穿画面…… ` +
        `再加上慢转（spin ${REEL_SPIN_DEG.min}–${REEL_SPIN_DEG.max} 度）、大字 grow 0.04–0.08，和镜头叠在一起，各层速度不同`,
      运镜加料: REEL_CAM_EXTRAS,
      别的运镜:
        'push / pull / drift / rise / orbit / still 这几种匀速运镜还认（cam:"still" 之类），但一般不用：不写 cam 就是 focus，纯字的一组照样整组框住、落稳后极慢地推。' +
        '构图不会再把运镜换成匀速推',
      分层: REEL_LAYERS.map((l) => `${l.key} ${l.name} ×${l.rate}（${l.desc}）`)
    },
    配色档: REEL_SCENE_LOOKS,
    底: {
      清单: REEL_BGS,
      说明:
        `**默认真实的照片和材质**：镜头没写 bg 时程序按配色档和构图配内置的真实材质照片（${[...REEL_MATERIAL_BGS].join(' / ')}），相邻两镜不重样；` +
        '满版构图没写底时拿 assets 里声明了、没用上的照片当底。场景照片（bg:{ kind:"asset", asset }）交代地点 / 年代最好。' +
        `程序画的底（${[...REEL_PROGRAM_BGS].join(' / ')}）只在镜头上点名时用，程序不会自己挑；全片都是程序底会被退回`
    },
    运镜清单: REEL_CAMS,
    元件: REEL_COMPS,
    元件公共字段: REEL_ITEM_FIELDS,
    入场: REEL_ENTERS,
    出场: {
      清单: REEL_EXITS,
      镜内换图:
        '一镜里换一张图不用硬切：旧的写 out + outAt（这一镜第几秒开始走），新的 delay ≥ 那个 outAt。镜头会冲着新进来的那张推（focus 按 delay 排），' +
        '已经走掉的字不再算「落稳时要整个留在画面里」。不写 outAt = 镜尾才走（一般不用）',
      写法: [
        { kind: 'sticker', asset: 'dollar', x: 0.5, y: 0.42, enter: 'fly', out: 'peel', outAt: 1.6 },
        { kind: 'sticker', asset: 'yuan', x: 0.5, y: 0.42, enter: 'pop', delay: 1.75 }
      ]
    },
    待机: { 清单: REEL_IDLES, 说明: '进场之后一直在的小动作，幅度很小。贴纸默认 float，带图钉的默认 sway、胶带贴住的不动；idle:"none" 关、idleAmp 调幅度' },
    行内标记:
      'title / label / band / doc 的文案里 ==词== 荧光笔划过（字压在色带上）、~~词~~ 删除线；默认进场 / 打完字之后划（markAt 改时间，秒是这一镜里的），' +
      '划的时候自动配「刷」的音效。别整句都划，划两三个字的重点',
    调色: {
      清单: REEL_TREATS,
      说明:
        '网上找的图色调五花八门，场景按配色档统一：真实照片底默认 unify，纪录黑白整套 mono，贴纸默认原样。' +
        'make_reel_scene 的 grade 统一改（"halftone" 全片网点 / { bg, sticker } 分开 / false 全关），单个元件 treat、单个底 bg.treat。**人脸照片给 treat:"none"**（黑白 / 网点会把脸做花）'
    },
    音效: {
      档位: REEL_SFX_MODES,
      说明:
        '场景自己按入场 / 出场 / 过渡配音效（渲染时合成进视频，压在人声下面 -8 dB）：pop「啵」、飞入 whoosh、升起 whoosh-up、甩镜 whip、推镜 / 推进物件 zoom、' +
        '打字 keyboard、逐词 swipe-text、印章 stamp、数字滚动 number-roll、荧光笔 / 圈注 swipe、新闻卡 / 翻页 / 撕纸 page、金币雨 coin-rain、撒钞票 cash、出场 whoosh-soft。' +
        '挤在一起的按优先级留。元件 sfx:false 不出声、sfx:"音效id" 换成自己的（list_sfx 查）；整体 sfx:"sparse" / "rich" / "off"、sfxGain 调音量'
    },
    镜头配方: {
      清单: REEL_RECIPES,
      说明: '镜头上写 recipe + 配方的字段，程序展开成一组摆好位置、排好先后的元件（再手写 items 会接在后面；d / bg / cam / trans 手写了按手写的）',
      写法: [
        { recipe: 'number', value: 1.28e12, prefix: '$', label: '美国国债', change: 3.2, stamp: '创新高' },
        { recipe: 'versus', a: { label: '石油美元', value: 87, asset: 'dollar' }, b: { label: '人民币结算', value: 13, asset: 'yuan' }, suffix: '%' },
        { recipe: 'chain', steps: ['油价上涨', '通胀抬头', '美联储加息'] },
        { recipe: 'route', from: '沙特阿拉伯', to: [121.5, 31.2], via: [[56.3, 26.6], [80, 6], [104, 1.3]], highlight: ['沙特阿拉伯'], title: '一船原油怎么到上海' },
        { recipe: 'quote', masthead: '路透社', date: '2026-10-12', title: '沙特考虑接受人民币结算', body: '据知情人士透露，==沙特正与中国积极谈判==，部分石油销售将以人民币计价。' }
      ]
    },
    跟着旁白:
      '元件上写 say:"旁白里的原话"（不写 delay），程序按词级转写换成 delay —— 讲到那个词它才出来、镜头才冲它推过去；镜头上写 say = 这一镜在说到这句时切进来（前一镜的 d 自动改）。' +
      '要传 startSec（这个场景放在时间线第几秒），render_mg_scene 默认放回那里。原话给短一点、有特征的几个字，转写里对不上会报出来',
    地图合规:
      '地图元件按 MGKit.geo 的合规画法：没装 china 数据包时只画海陆轮廓、不画国界，中国 / 台湾 / 港澳 / 印度不能高亮、不能当取景对象（程序会拦下来）；' +
      '要画就先跟用户说清楚、征得同意后 mg_data install pack=china。装了以后按标准国界、自动带南海诸岛；台湾 / 香港 / 澳门标「中国台湾」「中国香港」「中国澳门」；角上永远标「地图为示意图」',
    过渡: REEL_TRANS,
    过渡怎么挑: {
      按意思:
        '讲到「进入 / 穿过 / 深入 / 打开」→ through（transFrom = 上一镜的门、屏幕、照片、一个字）；「变成 / 换成 / 同样的」→ match（transFrom / transTo 两个形状像的主体）；' +
        '「新闻报道 / 屏幕上 / 视频里」→ screen（这一镜放 content:"prev" 的 screen）；镜头在一张大桌面上横着走 → pass；「回忆 / 后来 / 梦」→ defocus；' +
        '「崩了 / 打破」→ shatter；「建起来 / 长出来 / 扩张」→ grow（静态照片底自动按真实深度一块块长，近处先、天空最后）；「另一面 / 反过来」→ flip / spin；「去到远方」→ cloud；「下一条 / 第二」→ blocks / slice / cover；' +
        '「AI / 黑客 / 出事」→ glitch；「高光 / 温暖」→ leak；重音、快节奏列举 → cut',
      轮着来: '相邻两个切点别同一种；镜头连续 / 物件参与的为主，图形转场穿插，光效 / 故障一条片子一两次；全片硬切传 autoTrans:false',
      参数:
        'transFrom = 上一镜第几个元件（穿越 / 前景划过 / 匹配剪 / 碎裂 / 推进物件，不写挑最大的物件）；transTo = 这一镜第几个元件（匹配剪 / 画中画 / 万物生长 / 圆形展开）。' +
        '非 route 的老镜头表仍认 from / to；route 配方的 from / to 留给地名 / 经纬度，转场目标必须写 transFrom / transTo；' +
        'dir = 方向（前景划过 / 盖上 / 色块 / 切片 / 旋转甩 / 翻转）；transSec = 整个过渡多长（秒）。grow + 静态照片底会自动算真实深度（bg.depthGrow:false 关；depthBands / depthOrder / depthSpeed / depthBlur 调）；' +
        '过渡吃的是前后两镜自己的时间，镜头别太短（< 1.2 秒的镜头不适合要大半秒的过渡）'
    },
    物件动画: {
      清单: REEL_ANIMS,
      说明:
        '元件上写 anim（贴纸、屏幕、标签卡、大字都能用；复制类最适合贴纸）。animAt = 这一镜第几秒开始（不写 = 进完场）、animSec = 停多久 / 一个周期、count = 复制几张、' +
        'spread = 扇形张开的角度 / 摊开的间距倍数、amp = 幅度、close:false 展开了不收。**一镜里至少让一个东西自己动**，别只是贴上去不动',
      按意思:
        '钱 / 卡 / 票 / 牌 → fan 或 spread；越来越多、库存、积累 → stack；暴涨、爆款、一下子没了 → burst；贵、新品、奢侈 → shine；新、亮、宝贵 → sparkle；' +
        '信号、提醒、来电 → ring；最重要的那个 → glow；心动、警告 → pulse；闹钟、着急、生气 → shake；软、Q 弹 → wobble；硬币、翻面 → flip；展台上的奖杯 / logo → spin3d；' +
        '车、飞机、人「过去了」→ cross',
      写法: [
        { kind: 'sticker', asset: 'dollar', enter: 'drop', anim: 'fan', count: 5, animSec: 1.2, say: '美元' },
        { kind: 'sticker', asset: 'coin', enter: 'pop', anim: 'stack', count: 6, animSec: 1.5 },
        { kind: 'sticker', asset: 'bag', enter: 'emerge', anim: 'shine', animSec: 2 },
        { kind: 'sticker', asset: 'car', enter: 'none', anim: 'cross', from: 'left' }
      ]
    },
    设备屏幕: {
      机型: REEL_SCREEN_DEVICES,
      说明:
        'kind:"screen"：讲 App、网页、直播、视频、新闻播报、一张老照片时把内容放进手机 / 电视 / 笔记本 / 相框里，比一张方图像样。asset 放图片或视频；' +
        'content:"prev" = 上一镜的最后一张（配这一镜的 trans:"screen" 从屏幕里拉出来）；content:"next" = 下一镜的第一张（配下一镜的 trans:"through"，冲进屏幕）'
    },
    前景道具:
      'layer:"near"：一盆绿植、一盏台灯、一摞书、一枚硬币贴着镜头放在画面边上，默认虚焦（blur 0–1.5 调）、视差最大 —— 镜头一推一摇它就从前面掠过去，' +
      '画面立刻有纵深（参考片汽车史那条的台灯）。配 cam.dof（景深）更像实拍。一镜一两个，放在角上 / 下沿，别挡住主体和字',
    动态排版风: {
      说明:
        'look:"kinetic" 是 Vox2 的**另一种风格**（不是换个配色）：六条励志 / 观点口播的 MG（Comfort is a slow death、Confidence is proof、Live the present…）逐帧看出来的。' +
        '**字是主角**：一句话拆成一个个词按旁白的节奏出（phrase），关键词大号粗斜体（强调色绿或墨色），连接词很小很灰，大小词挤成一块；' +
        '底极简：白色影棚（中心亮四周灰）、整屏绿、黑，轮着来；素材是抠像（常压成黑白 / 纯色剪影）、线稿符号（心跳圈、钟、勾、叉）、UI 清单；' +
        '**转场全靠形状接形状**，几乎没有硬切；60fps 平滑，没有纸纹颗粒、模切白边、一拍二。',
      什么时候用: '励志、观点、心理学、人生建议、习惯 / 自律、认知类口播（15–90 秒），一句一个画面、靠字和节奏打人；讲产品、讲历史、讲数据还是用别的配色档',
      配了什么:
        'look:"kinetic" 时程序：不写底配影棚（白为主、隔几镜整屏绿、偶尔黑）；不写 trans 从 dot 收成圆点 / slide 卡片横滑 / iris 圆形展开 / defocus 虚焦 / bloom 色块圆盖 / liquid 液体灌满 / zoomin / match 里轮着配，' +
        '**底色一换（白 → 绿）自动用 bloom 带着新底色盖过去**；物件入场配升起 / 由虚变实 / 由远及近，形状 / 符号从点长出来；koma 0、无颗粒、无暗角、贴纸不调色不加白边。',
      一镜怎么拆:
        '一句话 = 一镜（1.5–3.5 秒）：① 一个 phrase 写这句话（say 写原话 → 每个词按转写的词时间戳出）；② 一个主体：抠像人物 / 物件（sticker，常 treat:"silhouette" 压成白 / 黑剪影，或 treat:"mono" 黑白）、' +
        '线稿符号（symbol）、UI 清单（checklist）、一个变形的形状（shape + morph）；③ 一两个装饰：角上的软边大绿圆点（shape soft:0.6 layer:"bg"）、底边的泼墨（shape:"splat"）、地平线的坡（shape:"hill"）。' +
        '同一镜里换下一句：上一句 out:"recede"（outAt = 下一句开口的那一刻）虚化退后、新的 phrase 在前面出 —— 不用每句都切镜头',
      phrase写法: [
        { kind: 'phrase', text: '**comfort**|is a|*death*', say: 'comfort is a slow death' },
        { kind: 'phrase', text: 'that were|*no* **smarter**|>than|*you.*', y: 0.22 },
        { kind: 'phrase', text: '舒适 是一种|**慢性死亡**', say: '舒适是一种慢性死亡' },
        { kind: 'phrase', text: "*don't exist*", box: 'white', y: 0.3 }
      ],
      过渡怎么挑:
        '一个结论 / 一个东西「收起来」换到下一个 → dot（transFrom = 上一镜那个东西，transTo = 这一镜接过来的符号 / 主体）；换一个例子、另一个人 → slide；' +
        '颜色变了 / 情绪变了 → bloom（transColor 写新底色）；回忆、「但是」、念头一转 → defocus；聚焦到一个人 → iris；「灌满 / 淹没 / 喝下去」→ liquid；推进一个词 / 一个方块到下一幕 → zoomin',
      写法: [
        {
          d: 2.2,
          bg: { kind: 'studio' },
          items: [
            { kind: 'sticker', asset: 'man_chair', treat: 'none', y: 0.5, w: 0.5 },
            { kind: 'phrase', text: '**comfort**|is a|*death*', y: 0.3, say: 'comfort is a slow death' },
            { kind: 'shape', shape: 'circle', size: 0.12, x: 0.4, y: 0.6, color: 'accent' }
          ]
        },
        {
          d: 2.6,
          trans: 'dot',
          transFrom: 0,
          transTo: 0,
          bg: { kind: 'studio', tint: '#111111' },
          items: [
            { kind: 'symbol', symbol: 'heart', ring: true, size: 0.3, y: 0.45 },
            { kind: 'phrase', text: '你的|**心跳**|还在', y: 0.75 }
          ]
        },
        {
          d: 2.4,
          trans: 'bloom',
          transColor: '#14c25a',
          bg: { kind: 'studio', tint: '#14c25a' },
          items: [
            { kind: 'checklist', title: 'To Do List', style: 'box', rows: ['冥想', '健康饮食', '去健身房', { text: '戒掉刷手机', state: 'cross' }] }
          ]
        },
        {
          d: 2.8,
          trans: 'slide',
          items: [
            { kind: 'shape', shape: 'dot', size: 0.05, y: 0.35, color: 'ink', morph: { to: 'pill', at: 0.5, w: 0.42, h: 0.05, text: '现在' } },
            { kind: 'shape', shape: 'dot', size: 0.06, y: 0.62, color: 'white', morph: { to: 'rect', at: 0.7, w: 0.42, h: 0.22, text: '真实的生活' } }
          ]
        }
      ]
    },
    抠像与合成: {
      说明:
        '第七版：22 条 Vox / EarnEdits 参考片（Michelin、Gucci、Chanel、NVIDIA、金字塔、汽车史、1930 乌拉圭、Sam Altman、巴菲特、马斯克、Supreme、高跟鞋…）逐帧看出来的做法。' +
        '**抠像主体不是贴上去就完了**：人从圆框里伸出头、背后一圈圈同心环在扭、绕着转的 3D 轨道环、背光一侧一圈轮廓光、地上一道倒影、劈成两半合上、白色排线擦掉露出本色；' +
        '**底在一镜里换掉而人不动**、照片里的人抠一份盖在大字上面（字插在人后面）；字里透出画面、身后一个放大的虚影、3D 透视、四角钉进照片里的屏幕；' +
        '聊天气泡 / 搜索框 / 通知 / 弹窗这些 UI；负片闪、老电视切台、卷帘门、幕布、鼓成球这些过渡；整屏的窗格光影、色差、网点。',
      抠像用的是程序自己的能力:
        'matte / bg.front / 破框：图片走 AI 一键抠像（人像 / 物体，设置 → AI 抠像里下载的 BiRefNet / RMBG / BEN2…）；写了 points / box 走 SAM 2.1 自定义抠像（点哪抠哪，边缘按原图贴合）；' +
        '视频走 AI 视频抠像（MODNet / BiRefNet，出透明视频，points / box 当自定义抠像的提示）。key 是色度抠像（绿幕 / 黑底的火和烟 / 白底线稿，引擎逐像素做，和时间线的色度抠像同一套）。' +
        'tilt / quad / anim:"wave" 是网格变形（和四角钉 / 网格变形效果同一个投影映射）。模型没装 / 没抠成不阻断，按原来的画法放，返回的「抠像」里写着每一处怎么抠的。',
      贴纸样式: REEL_STICKER_FIELDS,
      底: REEL_BG_FIELDS,
      任何元件: REEL_ITEM_FIELDS,
      覆盖层: `make_reel_scene 的 overlay：${REEL_OVERLAY_FIELDS}`,
      怎么挑: [
        '人物登场 / 人物和一句判断 → 照片底 + bg.front:"person" + 大字（face:"flat" / "outline"）压在人后面；讲到「后来 / 那一年」底按 bg.swap 换掉，人留在原地',
        '介绍一个人 → sticker matte:"person" + frame:"circle" + popOut:"top"（头伸出圆框，Supreme 那条），或 backdrop:"contour" 同心环（巴菲特那条）',
        '「最重要的那个」/ 科技感 → ring3d 轨道环、rim 轮廓光；产品 / 奢品 → mirror 倒影 + anim:"shine"',
        '一分为二 / 分裂 / 对半 → split；揭晓 / 「真面目」→ scribble 排线擦掉；一张接一张的例子 → swap 换图（swapFx:"flip" 像硬币翻面）',
        '绿幕素材、黑底的火 / 烟 / 光 → key（或 blend:"screen"）；黑白照片里只留一种颜色 → treat:"keep" + keepColor',
        '大字里透出画面 → fill:"bg"；字身后一个大虚影 → echo；一张卡片 / 一块屏幕斜着放 → tilt；把画面钉进照片里的电视 / 广告牌 → quad',
        '聊天 / 搜索 / 通知 / 报错 → ui；大切点上一下闪回 → trans:"negative"；年代 / 换频道 → "tv"；关店 / 第二天 → "shutter"；登场 → "curtain"；整个世界装进一颗球 → "sphere"',
        '质感：overlay.gobo 窗格光影（室内、悬疑）、halftone 网点（报纸、老广告）、lines:"v" 细竖条纹（奢品）、aberration 2–3 色差（科技）—— 一条片子挑一种'
      ],
      写法: [
        {
          d: 3.2,
          bg: { kind: 'asset', asset: 'ceo_photo', front: 'person', swap: [{ at: 1.8, kind: 'stripes', tint: '#0f5132', tint2: '#c0392b', count: 1, fx: 'blocks' }] },
          items: [{ kind: 'title', text: 'GUCCI', face: 'flat', size: 0.16, y: 0.32, fill: 'bg', echo: true, enter: 'scramble' }]
        },
        {
          d: 2.8,
          trans: 'negative',
          bg: { kind: 'dots' },
          items: [
            { kind: 'sticker', asset: 'founder', matte: 'person', frame: 'circle', popOut: 'top', ring: 'accent', w: 0.5, y: 0.45 },
            { kind: 'ui', ui: 'notify', title: 'Bank', text: '+ $1,000,000', y: 0.15, enter: 'rise', delay: 0.6 }
          ]
        },
        {
          d: 3,
          trans: 'shutter',
          bg: { kind: 'blackmarble' },
          items: [
            { kind: 'sticker', asset: 'coin', ring3d: { count: 6 }, rim: { color: '#ffd166' }, mirror: true, anim: 'spin3d', w: 0.42 },
            { kind: 'label', text: 'Jensen Huang', enter: 'write', y: 0.72 }
          ]
        },
        {
          d: 2.6,
          bg: { kind: 'asset', asset: 'street' },
          items: [
            { kind: 'sticker', asset: 'chart_shot', frame: 'print', quad: [0.18, 0.3, 0.82, 0.27, 0.84, 0.62, 0.16, 0.6] },
            { kind: 'sticker', asset: 'flame_on_black', key: 'black', w: 0.7, y: 0.72 }
          ]
        }
      ]
    },
    几镜的写法: {
      说明:
        '下面几种是**不同构图的写法**，不是要照抄的版式：同一条片子里把它们轮着用，每组按那句话的意思挑；几组拼成一镜见「大画布.写法」。' +
        '只写 frame 不写位置时程序会摆（横竖屏两套，每次略有不同）；要精确就自己写 x / y（程序照样查切字 / 压脸）。字、物件都待在字幕带上面。',
      满版场景配小字: {
        frame: 'full',
        bg: { kind: 'asset', asset: 'boutique' },
        say: '二零一九年',
        items: [
          { kind: 'title', text: '2019', face: 'serif', size: 0.07 },
          { kind: 'label', text: '一只经典款', say: '经典款' }
        ],
        要点: '底图本身就是画面（门店 / 街景 / 历史场景），字缩到角上和下三分之一，镜头整组框住、落稳后慢慢推'
      },
      字在物件后: {
        frame: 'behind',
        bg: { kind: 'darkwood' },
        items: [
          { kind: 'title', text: '2008', face: 'flat', enter: 'pop' },
          { kind: 'sticker', asset: 'ceo', enter: 'rise', delay: 0.25 }
        ],
        要点: '超大的字铺在中景、人站在前景挡住一截 —— 人物登场、年份 / 数字压场（人像的脸不会被字盖住，排版检查会查）'
      },
      俯拍桌面: {
        frame: 'flatlay',
        items: [
          { kind: 'sticker', asset: 'bagA', enter: 'fly' },
          { kind: 'sticker', asset: 'bagB', delay: 0.35 },
          { kind: 'sticker', asset: 'bagC', delay: 0.7 },
          { kind: 'band', text: '全都涨了价', delay: 1.2 }
        ],
        要点: '一堆同类的东西散在木桌 / 桌垫上、各带一点角度（不写底就配木纹、桌垫这类真实材质）'
      },
      纯字海报: {
        frame: 'type',
        d: 1.6,
        items: [{ kind: 'title', text: '真正的|原因是', face: 'boxed', enter: 'words' }],
        要点: '转折 / 换段：没有物件，一句话撑满画面（白墙 / 水泥 / 黑大理石这类底），短 —— 1.5 秒左右'
      },
      主角压在大字下: {
        frame: 'low',
        trans: 'whip',
        items: [
          { kind: 'title', text: '它卖不动', face: 'flat' },
          { kind: 'sticker', asset: 'burger', enter: 'fly', spin: 8 },
          { kind: 'cloud', count: 3, y: 0.7 }
        ],
        要点: '一句判断压在上半屏、佐证的物件落在下面；前景云压住物件下沿（遮挡是点缀，全片两三次）'
      }
    },
    提示: '素材用 assets={{ sky: "<assetId>", mac: "<assetId>" }} 声明（list_assets 查 id），元件里按名字引用。',
    贴纸抠图:
      'sticker 用到的图片**程序会自动抠**：白底 / 纯色底、「免抠 PNG」站画出来的棋盘格假透明底去掉，四周留白裁掉（物件按 w 放就是物件本身那么大）。' +
      '背景是实景的照片按颜色抠不了，会按照片卡（白边 + 投影）放 —— 要物件贴纸就挑白底 / 纯色底 / 透明底的图。返回的「贴纸处理」里写着每张怎么处理的。',
    字幕:
      '程序按时间线上字幕的位置（还没字幕就按默认 86% 的位置）算出字幕带：字、物件、标签卡和镜头取景都待在它上面，压进去的自动挪上来；' +
      '标签卡别写和这句字幕一样的话。免责声明（不构成投资建议之类）不放进镜头里，片尾 add_source_credits 会带上。',
    素材用什么:
      '**旁白里提到的名词和形容词都要有画面**（用户：「提及的很多名词和形容词都没有体现出来，都没有素材」）：先把每句话里的东西（人、公司、产品、地点、钱、数字）和形容词（贵、快、暴涨、危险、新）列出来，' +
      '名词配物件贴纸 / 照片卡 / 屏幕 / 视频，形容词配动画（贵 → shine、暴涨 → burst、危险 → shake + 红色 ring）、印章、荧光笔、图标、数字。一组一个主体 + 两三个陪衬，别一镜只有一张图。' +
      '**图片和视频都能用**：底是场景照片 / 实拍视频 / 真实材质（不写 bg 用内置材质照片），物件是抠好的透明 PNG；会动的东西（车开过、人群、火箭发射、屏幕录像）用视频 —— ' +
      '当底（bg:{ kind:"asset", asset, in }）、当照片卡贴纸、放进 screen 的屏幕里都行（in = 从第几秒播、loop 循环）。' +
      '素材库没有就 search_web_media 联网找（图片 kind:"image"，物件的检索词加 png / transparent；视频 kind:"video"），' +
      '真实的搜不到或都被水印挡住才 generate_asset({ prompt, transparent: true, searchedQuery, whyNotReal }) 出透明图。'
  })
}

// ── 镜头配方：常见的几种镜头一句话写出来，展开成元件 ────────────────

/**
 * 配方展开成一镜的元件（在校验之前展开，展开出来的和手写的一样校验）。镜头上手写的 items 接在配方的后面；
 * d / bg / cam / trans 手写了就按手写的。位置都摆在字幕带上面（y ≤ 0.75），镜头按 delay 一个个跟过去。
 */
export const REEL_RECIPES: ReadonlyArray<{ key: string; name: string; desc: string; fields: string }> = [
  { key: 'number', name: '数字冲击', desc: '一个大数字滚出来（「1.28 万亿」那种）+ 上面一句说明 + 涨跌徽章，可垫一张物件贴纸、盖个章', fields: 'value（必填）, from, label, prefix, suffix, zh, decimals, change（涨跌幅 %，给了带徽章）, asset, stamp' },
  { key: 'versus', name: 'A 对比 B', desc: '左右两张物件贴纸（或两张大标签）+ 中间 VS 印章；两边给了 value 再加一张对比条', fields: 'a / b: { label, value?, asset? }, title, prefix, suffix' },
  { key: 'chain', name: '因果链', desc: '几张标签卡从上往下一张张飞进来，箭头一节节连起来（油价涨 → 通胀 → 加息）', fields: 'steps: [文字…]（2–4 个）, title' },
  { key: 'timeline', name: '时间线', desc: '年份方块 + 事件衬条一行行往下排，镜头一行行跟', fields: 'events: [{ year, text }]（2–4 个）, title' },
  { key: 'route', name: '地图路线', desc: '地图卡上从 A 到 B 描出航线 / 油轮路线，两头落地点钉', fields: 'from, to（国家名或 [经, 纬]）, via（途经点 [[经, 纬]…]）, highlight, title, dash（默认 true 虚线）' },
  { key: 'quote', name: '新闻引用', desc: '一张新闻纸卡进来，荧光笔划过关键句，镜头跟着推近那一句', fields: 'masthead, date, title, body（==关键句==）, asset（截图）, region' },
  { key: 'person', name: '人物介绍', desc: '人物照片卡（胶带贴着、不调色）+ 名字大字 + 身份衬条 + 一两张事实标签', fields: 'asset（照片，必填）, name（必填）, role, facts: [文字…]' },
  { key: 'stat', name: '数据卡', desc: '一张柱状 / 折线 / 对比图卡，最该看的那一根高亮', fields: 'chart: bars（默认）| line | compare, data（必填）, title, highlight, prefix, suffix' }
]

const RECIPE_KEYS = new Set(REEL_RECIPES.map((r) => r.key))
const RECIPE_ZH: Record<string, string> = Object.fromEntries(REEL_RECIPES.map((r) => [r.name.replace(/\s+/g, ''), r.key]))
const resolveRecipe = (v: unknown): string | null => {
  const s = str(v).replace(/\s+/g, '')
  if (!s) return null
  if (RECIPE_KEYS.has(s.toLowerCase())) return s.toLowerCase()
  return RECIPE_ZH[s] ?? REEL_RECIPES.find((r) => r.name.replace(/\s+/g, '').includes(s))?.key ?? null
}

/** 配方 → { d, bg, items }；缺了必填的返回 error */
function expandRecipe(key: string, s: Raw): { items: Raw[]; d: number; bg?: Raw; error?: string } {
  const title = str(s.title)
  const head: Raw[] = title ? [{ kind: 'title', text: title, layer: 'fg', y: 0.11, size: 0.062, enter: 'words' }] : []
  const top = title ? 0.24 : 0.18
  if (key === 'number') {
    const value = num(s.value)
    if (value === undefined) return { items: [], d: 3, error: '配方 number 要给 value（数字）' }
    const label = str(s.label)
    const items: Raw[] = []
    /**
     * 竖着排满字幕带上面那一块：说明 → 数字 → 徽章 → 印章（盖在最下面，不压在数字上 —— 实测压在「36 万亿」上数字就读不清了）。
     * 有物件贴纸时整组往上提，贴纸垫在下半截，印章斜盖在贴纸的右上角。
     */
    const pic = Boolean(str(s.asset))
    const y0 = pic ? 0.14 : 0.22
    if (pic) items.push({ kind: 'sticker', asset: str(s.asset), layer: 'mid', x: 0.5, y: 0.6, w: 0.5, maxH: 0.3, enter: 'fly', spin: 6 })
    if (label) items.push({ kind: 'title', text: label, layer: 'fg', y: y0, size: 0.06, enter: 'words' })
    const rollAt = label ? 0.35 : 0.1
    const cy = label ? y0 + 0.14 : y0 + 0.06
    items.push({
      kind: 'counter', value, layer: 'fg', y: cy, size: 0.11, delay: rollAt,
      ...(num(s.from) !== undefined ? { from: num(s.from) } : {}),
      ...(s.prefix !== undefined ? { prefix: s.prefix } : {}),
      ...(s.suffix !== undefined ? { suffix: s.suffix } : {}),
      ...(s.zh !== undefined ? { zh: s.zh } : {}),
      ...(s.decimals !== undefined ? { decimals: s.decimals } : {}),
      ...(num(s.change) !== undefined ? { tone: true } : {})
    })
    const by = cy + 0.12
    if (num(s.change) !== undefined) items.push({ kind: 'badge', value: num(s.change), layer: 'fg', y: by, delay: rollAt + 1.25 })
    if (str(s.stamp)) {
      items.push({
        kind: 'stamp', text: str(s.stamp), layer: 'fg', size: 0.055, delay: rollAt + 1.4,
        ...(pic ? { x: 0.72, y: 0.5 } : { x: 0.5, y: (num(s.change) !== undefined ? by : cy) + 0.14 })
      })
    }
    return { items, d: 3.2, bg: { kind: 'paper' } }
  }
  if (key === 'versus') {
    const a = (s.a && typeof s.a === 'object' ? s.a : {}) as Raw
    const b = (s.b && typeof s.b === 'object' ? s.b : {}) as Raw
    if (!str(a.label) || !str(b.label)) return { items: [], d: 3, error: '配方 versus 要给 a / b，各带 label（可选 value、asset）' }
    const items: Raw[] = [...head]
    const pics = Boolean(str(a.asset) && str(b.asset))
    const y = top + 0.14
    if (pics) {
      items.push({ kind: 'sticker', asset: str(a.asset), layer: 'mid', x: 0.27, y, w: 0.38, maxH: 0.26, enter: 'fly', from: 'left', delay: 0.1 })
      items.push({ kind: 'sticker', asset: str(b.asset), layer: 'mid', x: 0.73, y, w: 0.38, maxH: 0.26, enter: 'fly', from: 'right', delay: 0.4 })
    }
    const ly = pics ? y + 0.19 : y
    items.push({ kind: 'label', text: str(a.label), layer: 'fg', x: 0.27, y: ly, w: 0.4, size: pics ? 0.04 : 0.05, enter: pics ? 'pop' : 'fly', from: 'left', delay: pics ? 0.7 : 0.1 })
    items.push({ kind: 'label', text: str(b.label), layer: 'fg', x: 0.73, y: ly, w: 0.4, size: pics ? 0.04 : 0.05, enter: pics ? 'pop' : 'fly', from: 'right', delay: pics ? 0.9 : 0.45 })
    // VS 小一点：两张贴纸中间只隔 8% 个画面宽，印章大了两边都压住
    items.push({ kind: 'stamp', text: 'VS', layer: 'fg', x: 0.5, y: pics ? y : ly, size: 0.05, rot: -8, delay: pics ? 1.15 : 0.8 })
    if (num(a.value) !== undefined && num(b.value) !== undefined) {
      items.push({
        kind: 'compare', layer: 'mid', y: Math.min(0.68, ly + 0.17), h: 0.15, w: 0.86, delay: pics ? 1.5 : 1.1,
        data: [{ label: str(a.label), value: num(a.value) }, { label: str(b.label), value: num(b.value) }],
        ...(s.prefix !== undefined ? { prefix: s.prefix } : {}),
        ...(s.suffix !== undefined ? { suffix: s.suffix } : {})
      })
    }
    return { items, d: 3.6 }
  }
  if (key === 'chain') {
    const steps = (Array.isArray(s.steps) ? s.steps : []).map(str).filter(Boolean).slice(0, 4)
    if (steps.length < 2) return { items: [], d: 3, error: '配方 chain 要给 steps（2–4 个文字，按因果先后）' }
    const items: Raw[] = [...head]
    // 一节一节隔 0.2 个画面高，整串摆在字幕带上面那一块的中间（隔得太开，镜头跟到后面时前面的卡片只剩半截挂在画面顶上）
    const gap = Math.min(0.2, (0.7 - top) / Math.max(1, steps.length - 1))
    const y0 = Math.max(top, 0.44 - (gap * (steps.length - 1)) / 2)
    const first = items.length
    steps.forEach((text, i) => {
      items.push({ kind: 'label', text, layer: 'fg', x: 0.5, y: Math.round((y0 + gap * i) * 1000) / 1000, w: 0.64, size: 0.044, enter: 'fly', from: i % 2 ? 'right' : 'left', delay: 0.15 + i * 0.8 })
    })
    steps.slice(1).forEach((_, i) => {
      items.push({ kind: 'arrow', from: first + i, to: first + i + 1, bend: i % 2 ? -0.35 : 0.35, delay: 0.15 + (i + 1) * 0.8 - 0.3, drawSec: 0.3 })
    })
    return { items, d: Math.round((0.15 + steps.length * 0.8 + 0.8) * 10) / 10 }
  }
  if (key === 'timeline') {
    const events = (Array.isArray(s.events) ? s.events : [])
      .map((e) => (e && typeof e === 'object' ? { year: str((e as Raw).year), text: str((e as Raw).text) } : { year: '', text: str(e) }))
      .filter((e) => e.year || e.text)
      .slice(0, 4)
    if (events.length < 2) return { items: [], d: 3, error: '配方 timeline 要给 events（2–4 个 { year, text }）' }
    const items: Raw[] = [...head]
    // 一行隔 0.15 个画面高、整块居中（实测两行隔了半个画面，镜头推向第二行时第一行被切掉一半挂在画面顶上）
    const gap = Math.min(0.15, (0.7 - top) / Math.max(1, events.length - 1))
    const y0 = Math.max(top, 0.44 - (gap * (events.length - 1)) / 2)
    events.forEach((e, i) => {
      const y = Math.round((y0 + gap * i) * 1000) / 1000
      if (e.year) items.push({ kind: 'tiles', text: e.year, layer: 'fg', x: 0.24, y, size: 0.04, delay: 0.2 + i * 0.75 })
      // focus:true：衬条默认不当镜头的重点，这里要和同一行的年份方块一起框住（不然推向方块时把衬条切掉一半，镜头只好不推）
      if (e.text) items.push({ kind: 'band', text: e.text, layer: 'fg', x: e.year ? 0.47 : 0.14, y, w: e.year ? 0.47 : 0.72, size: 0.05, delay: 0.32 + i * 0.75, focus: true })
    })
    return { items, d: Math.round((0.3 + events.length * 0.75 + 0.9) * 10) / 10 }
  }
  if (key === 'route') {
    if (s.from === undefined || s.to === undefined) return { items: [], d: 3, error: '配方 route 要给 from / to（国家名或 [经, 纬]）' }
    const via = Array.isArray(s.via) ? (s.via as unknown[]).filter((p) => Array.isArray(p)) : []
    const name = (v: unknown): string => (typeof v === 'string' ? v : '')
    const items: Raw[] = [...head]
    items.push({
      kind: 'map', layer: 'mid', y: title ? 0.47 : 0.42, w: 0.9,
      ...(s.highlight !== undefined ? { highlight: s.highlight } : {}),
      routes: [{ path: [s.from, ...via, s.to], dash: s.dash !== false }],
      pins: [{ at: s.from, label: str(s.fromLabel) || name(s.from) }, { at: s.to, label: str(s.toLabel) || name(s.to) }]
    })
    return { items, d: 4 }
  }
  if (key === 'quote') {
    if (!str(s.title) && !str(s.body) && !str(s.asset)) return { items: [], d: 3, error: '配方 quote 要给 title / body / asset（截图）里至少一样' }
    const doc: Raw = { kind: 'doc', layer: 'mid', y: 0.44, w: 0.84 }
    for (const k of ['masthead', 'date', 'title', 'body', 'asset', 'region', 'markAt']) if (s[k] !== undefined) doc[k] = s[k]
    return { items: [doc], d: 4.2 }
  }
  if (key === 'person') {
    if (!str(s.asset) || !str(s.name)) return { items: [], d: 3, error: '配方 person 要给 asset（人物照片）和 name' }
    const items: Raw[] = [
      // 人脸照片：不调色（黑白 / 网点会把脸做花）、按照片卡贴（胶带）
      { kind: 'sticker', asset: str(s.asset), frame: 'print', treat: 'none', tape: 'top', layer: 'mid', x: 0.5, y: 0.33, w: 0.52, maxH: 0.36, rot: -2, enter: 'fly' },
      { kind: 'title', text: str(s.name), layer: 'fg', y: 0.6, size: 0.066, enter: 'pop', delay: 0.45 }
    ]
    if (str(s.role)) items.push({ kind: 'band', text: str(s.role), layer: 'fg', x: 0.2, y: 0.69, w: 0.6, size: 0.048, delay: 0.75 })
    const facts = (Array.isArray(s.facts) ? s.facts : []).map(str).filter(Boolean).slice(0, 2)
    facts.forEach((text, i) => {
      items.push({ kind: 'label', text, layer: 'fg', x: i ? 0.25 : 0.75, y: i ? 0.47 : 0.17, w: 0.42, size: 0.034, rot: i ? -4 : 4, enter: 'pop', delay: 1.1 + i * 0.4 })
    })
    return { items, d: 3.6 }
  }
  // stat
  const chart = s.chart === 'line' || s.chart === 'compare' ? s.chart : 'bars'
  if (!Array.isArray(s.data) && !(s.data && typeof s.data === 'object')) return { items: [], d: 3, error: '配方 stat 要给 data（[数] 或 [{ label, value }]）' }
  const it: Raw = { kind: chart, layer: 'mid', y: 0.44, w: 0.86, h: chart === 'compare' ? undefined : 0.34, data: s.data }
  for (const k of ['title', 'highlight', 'prefix', 'suffix', 'zh', 'decimals', 'conv']) if (s[k] !== undefined) it[k] = s[k]
  if (it.h === undefined) delete it.h
  return { items: [it], d: 3.6 }
}

// ── 校验 + 规范化镜头表 ─────────────────────────────────────────────

type Shot = {
  d: number
  bg: Raw
  cam: Raw
  trans: string
  /** 模型自己写了 trans（没写的由 autoTransitions 轮着配，autoTrans:false 时全是硬切） */
  transGiven?: boolean
  /** 程序配的过渡（报回去标「程序挑」） */
  transAuto?: boolean
  whipDir?: string
  whipSec?: number
  /** 两镜合成过渡的方向 / 整个过渡多长（秒） */
  dir?: string
  transSec?: number
  /** 第六版：形状过渡（收成圆点 / 色块圆盖 / 液体灌满）的颜色：颜色名或 #hex */
  transColor?: string
  /** 推进物件 / 穿越 / 前景划过 / 匹配剪 / 碎裂冲着上一镜的第几个元件 */
  from?: number
  /** 匹配剪 / 画中画 / 万物生长 / 圆形展开：这一镜的第几个元件接过渡 */
  to?: number
  /** 这一镜在旁白说到这句原话时切进来（按转写换算，见 applySay） */
  say?: string
  /** 用了哪个配方（报回去用） */
  recipe?: string
  /** 构图（REEL_FRAMES 的 key；没写由 layoutBoards 按内容挑），见 reelFrames.ts */
  frame?: string
  /** 分栏 / 特写 / 满版 / 照片卡的物件或字在哪一边 */
  side?: 'left' | 'right'
  /** 模型自己写了底 / 运镜 / 时长（没写底的配真实材质；时长没写按组的字数排），存场景前去掉 */
  bgGiven?: boolean
  camGiven?: boolean
  dGiven?: boolean
  /** 一镜几组（大画布）：每组的设置；组里的元件拍平进 items、带 __g（第几组） */
  groups?: GroupMeta[]
  items: Raw[]
}

const DIRS4 = ['bottom', 'top', 'left', 'right']
/** 要用上一镜的一个元件（工具参数 transFrom，进引擎后字段名 from）的过渡 */
export const FROM_TRANS: ReadonlySet<string> = new Set(['zoomin', 'through', 'pass', 'match', 'shatter', 'dot'])
/** 要用这一镜的一个元件（工具参数 transTo，进引擎后字段名 to）的过渡（第七版：sphere 鼓成球缩进这一镜的一个东西） */
export const TO_TRANS: ReadonlySet<string> = new Set(['match', 'screen', 'grow', 'iris', 'dot', 'sphere'])
const hasData = (v: unknown, min: number): boolean =>
  Array.isArray(v) ? v.filter((d) => (d && typeof d === 'object' ? Number.isFinite(Number((d as Raw).value)) : Number.isFinite(Number(d)))).length >= min : Boolean(v && typeof v === 'object' && Object.keys(v as Raw).length >= min)
const refIndex = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) ? v : typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : null)

/**
 * 聚焦跟拍的参数：只拦明显写错的（越界、曲线名认不出），合理范围内的交给引擎。
 * 范围和引擎 reel.js 的 focusPlan 夹值的口径一致 —— 这里先报出来，比引擎悄悄夹住更好查。
 */
function focusErrors(cam: Raw, at: string): string[] {
  const errors: string[] = []
  const range = (key: string, lo: number, hi: number, hint: string): void => {
    const v = num(cam[key])
    if (cam[key] !== undefined && (v === undefined || v < lo || v > hi)) errors.push(`${at}：cam.${key}=${String(cam[key])} 不合适（${lo}–${hi}，${hint}）`)
  }
  range('step', 0, 0.4, `每拍推近多少，默认 ${REEL_FOCUS.step}`)
  range('center', 0, 1, `把目标往画面中心拉多少，默认 ${REEL_FOCUS.center}，1 = 正中`)
  range('dur', 0.2, 3, `一记移动多久，默认 ${REEL_FOCUS.dur} 秒`)
  range('drift', -0.08, 0.08, `两拍之间每秒慢推多少，默认 ${REEL_FOCUS.drift}`)
  range('tilt', 0, 12, `每拍顺带转几度，默认 ${REEL_FOCUS.tilt}`)
  range('maxZoom', 1, 3, `最多推到几倍，默认 ${REEL_FOCUS.maxZoom}`)
  range('blur', 0, 1.5, `运动模糊快门，默认 ${REEL_FOCUS.blur}，0 = 关`)
  range('wiggle', 0, 40, '极轻的手持感，px@1080，默认 0 = 关；教程里给 5–10')
  range('wiggleHz', 0.1, 6, '手持感的频率，教程里 0.7–1.5')
  if (cam.beats !== undefined && !Array.isArray(cam.beats)) errors.push(`${at}：cam.beats 要是数组 [{ at, to, zoom, dur, center, rot, ease }]`)
  if (Array.isArray(cam.beats)) {
    ; (cam.beats as Raw[]).forEach((beat, j) => {
      const b = beat && typeof beat === 'object' ? beat : {}
      const bad = (msg: string): void => {
        errors.push(`${at}第 ${j + 1} 拍：${msg}`)
      }
      const zoom = num(b.zoom)
      if (b.zoom !== undefined && (zoom === undefined || zoom < 0.5 || zoom > 3)) bad(`zoom=${String(b.zoom)} 不合适（0.5–3；1 = 原大，教程里一拍推 1.1 左右）`)
      const dur = num(b.dur)
      if (b.dur !== undefined && (dur === undefined || dur < 0.15 || dur > 4)) bad(`dur=${String(b.dur)} 不合适（0.15–4 秒）`)
      const center = num(b.center)
      if (b.center !== undefined && (center === undefined || center < 0 || center > 1)) bad(`center=${String(b.center)} 不合适（0–1）`)
      if (b.ease !== undefined) {
        const ease = resolveReelFocusEase(b.ease)
        if (!ease) bad(`没有曲线「${String(b.ease)}」，有 ${REEL_FOCUS_EASES.map((e) => e.key).join(' / ')}`)
        else b.ease = ease
      }
      if (b.to !== undefined && typeof b.to !== 'number' && !(b.to && typeof b.to === 'object') && !/^\d+$/.test(String(b.to))) {
        bad(`to 要么是元件序号（从 0 数），要么是 { x, y }（画面比例，可以超出 0–1 摆在画外）`)
      }
    })
  }
  return errors
}

/** 第五版的运镜字段（景深 / 希区柯克变焦 / 整镜歪 / 冲击震动），哪种运镜都能写 */
function camExtraErrors(cam: Raw, at: string, d: number): string[] {
  const errors: string[] = []
  const range = (key: string, lo: number, hi: number, hint: string): void => {
    const v = num(cam[key])
    if (cam[key] !== undefined && (v === undefined || v < lo || v > hi)) errors.push(`${at}：cam.${key}=${String(cam[key])} 不合适（${lo}–${hi}，${hint}）`)
  }
  range('dof', 0, 1.5, '景深：离对焦面越远越虚，0.6–1 常用')
  range('dolly', -0.6, 0.6, '希区柯克变焦：正数远的越来越大，0.2–0.4 就很明显')
  range('roll', -20, 20, '整镜慢慢歪几度')
  if (cam.shake !== undefined && cam.shake !== false) range('shake', 0, 3, '冲击震动的强弱，默认 1，0 / false 关')
  if (cam.shakes !== undefined) {
    if (!Array.isArray(cam.shakes)) errors.push(`${at}：cam.shakes 要是数组 [{ at 秒, amp }]`)
    else
      (cam.shakes as unknown[]).forEach((k, j) => {
        const a = num(k && typeof k === 'object' ? (k as Raw).at : k)
        if (a === undefined || a < 0 || a >= d) errors.push(`${at}：cam.shakes 第 ${j + 1} 下的 at=${String(k && typeof k === 'object' ? (k as Raw).at : k)} 不在这一镜里（0–${r2(d)} 秒）`)
      })
  }
  return errors
}

/**
 * 免责声明的说法：不进正片画面（用户：「这个怎么可以出现在正片当中，就算要出现也是出现在资料来源的片段当中」）。
 * 片尾资料来源卡带它（add_source_credits 的 disclaimer，财经 / 法律题材自动带）。
 */
export const DISCLAIMER_TEXT = /不构成(?:任何)?(?:投资|法律|理财)(?:建议|意见)|仅供参考|投资(?:有风险|需谨慎)|市场有风险|免责声明|仅为普法/

function normalizeShots(raw: unknown): { shots: Shot[]; errors: string[]; total: number } {
  const errors: string[] = []
  const list = Array.isArray(raw) ? (raw as Raw[]) : []
  const shots: Shot[] = []
  let total = 0
  list.forEach((raw0, i) => {
    const at = `第 ${i + 1} 镜`
    // 配方：先展开成元件（展开出来的和手写的一样校验；手写的 items 接在后面）
    let entry: Raw = raw0 && typeof raw0 === 'object' ? raw0 : {}
    let recipe: string | undefined
    if (entry.recipe !== undefined && entry.recipe !== null && entry.recipe !== '') {
      const key = resolveRecipe(entry.recipe)
      if (!key) errors.push(`${at}：没有配方「${String(entry.recipe)}」，有 ${REEL_RECIPES.map((r) => `${r.key} ${r.name}`).join(' / ')}`)
      else {
        const ex = expandRecipe(key, entry)
        if (ex.error) errors.push(`${at}：${ex.error}`)
        recipe = key
        entry = { ...entry, d: entry.d ?? ex.d, bg: entry.bg ?? ex.bg, items: [...ex.items, ...(Array.isArray(entry.items) ? (entry.items as Raw[]) : [])] }
      }
    }
    /**
     * 大画布：groups（一镜几组）拍平进 items、每个元件带 __g（第几组），组的设置留在 groups 里。
     * 组里也能写 recipe（展开成这一组的元件）；圈注 / 箭头在组里写的序号按这一组数，这里换成整镜的序号。
     */
    let groups: GroupMeta[] | undefined
    const groupOffsets: number[] = []
    if (entry.groups !== undefined && entry.groups !== null) {
      if (!Array.isArray(entry.groups) || !entry.groups.length) errors.push(`${at}：groups 要是非空数组（一组 = { say, frame, items }）`)
      else {
        if (Array.isArray(entry.items) && entry.items.length) errors.push(`${at}：items 和 groups 只写一个 —— 一镜几组就把元件都写进各组的 items`)
        if (recipe) errors.push(`${at}：写了 groups 就把 recipe 写到组里（{ recipe, …配方字段, say }）`)
        const metas: GroupMeta[] = []
        groups = metas
        const flat: Raw[] = []
          ; (entry.groups as unknown[]).forEach((g0, gi) => {
            const where = `${at}第 ${gi + 1} 组`
            const g: Raw = g0 && typeof g0 === 'object' ? (g0 as Raw) : {}
            let its = Array.isArray(g.items) ? (g.items as Raw[]) : []
            if (g.recipe !== undefined && g.recipe !== null && g.recipe !== '') {
              const key = resolveRecipe(g.recipe)
              if (!key) errors.push(`${where}：没有配方「${String(g.recipe)}」，有 ${REEL_RECIPES.map((r) => `${r.key} ${r.name}`).join(' / ')}`)
              else {
                const ex = expandRecipe(key, g)
                if (ex.error) errors.push(`${where}：${ex.error}`)
                its = [...ex.items, ...its]
              }
            }
            if (!its.length) errors.push(`${where}：items 是空的（一组至少一个元件：一个主体 + 它的字）`)
            const meta: GroupMeta = {}
            if (g.say !== undefined) {
              if (!str(g.say)) errors.push(`${where}：say 要是旁白里的一句原话（镜头在说到它时摇到这一组）`)
              else meta.say = str(g.say)
            }
            if (g.at !== undefined) {
              const v = num(g.at)
              if (v === undefined || v < 0) errors.push(`${where}：at=${String(g.at)} 不对（这一组在这一镜的第几秒开始，≥ 0）`)
              else meta.at = v
            }
            if (g.sec !== undefined) {
              const v = num(g.sec)
              if (v === undefined || v < 0.8 || v > 20) errors.push(`${where}：sec=${String(g.sec)} 不合适（这一组停多久，0.8–20 秒）`)
              else meta.sec = v
            }
            if (g.frame !== undefined && g.frame !== null && g.frame !== '') {
              const f = resolveReelFrame(g.frame)
              if (!f) errors.push(`${where}：没有构图「${String(g.frame)}」，有 ${REEL_FRAMES.map((x) => `${x.key} ${x.name}`).join(' / ')}`)
              else meta.frame = f
            }
            const sideRaw = str(g.side)
            if (sideRaw) {
              const s = /^(left|左)/i.test(sideRaw) ? 'left' : /^(right|右)/i.test(sideRaw) ? 'right' : undefined
              if (!s) errors.push(`${where}：side="${sideRaw}" 不认识（left / right）`)
              else meta.side = s
            }
            if (g.view !== undefined && g.view !== '') {
              const v = resolveReelView(g.view)
              if (!v) errors.push(`${where}：没有取景「${String(g.view)}」，有 ${REEL_VIEWS.map((x) => `${x.key} ${x.name}`).join(' / ')}`)
              else meta.view = v
            }
            if (g.place !== undefined && g.place !== '') {
              const p = resolveReelPlace(g.place)
              if (!p) errors.push(`${where}：place="${String(g.place)}" 不认识（摆在上一组的哪边：${REEL_PLACES.map((x) => `${x.key} ${x.name}`).join(' / ')}）`)
              else if (gi === 0) errors.push(`${where}：第一组不用写 place（它就在画布的起点）`)
              else meta.place = p
            }
            if (g.z !== undefined) {
              const v = num(g.z)
              if (v === undefined || v < 0.6 || v > 1.5) errors.push(`${where}：z=${String(g.z)} 不合适（这一组的远近 0.6–1.5，1 = 和镜头同一个面，越大越近、摇起来走得越快）`)
              else meta.z = v
            }
            if (g.ease !== undefined && g.ease !== '') {
              const e = resolveReelFocusEase(g.ease)
              if (!e) errors.push(`${where}：没有曲线「${String(g.ease)}」，有 ${REEL_FOCUS_EASES.map((x) => x.key).join(' / ')}`)
              else meta.ease = e
            }
            groupOffsets[gi] = flat.length
            const offset = flat.length
            for (const raw of its) {
              const it: Raw = { ...(raw && typeof raw === 'object' ? raw : {}) }
              it.__g = gi
              const kind = resolveReelComp(it.kind)
              if (kind === 'mark' || kind === 'arrow') {
                for (const key of ['to', 'from']) {
                  const n = refIndex(it[key])
                  if (n !== null) it[key] = n + offset
                }
              }
              flat.push(it)
            }
            metas.push(meta)
          })
        entry = { ...entry, items: flat }
      }
    }
    const posOf = (it: Raw, k: number): string =>
      typeof it.__g === 'number' ? `${at}第 ${it.__g + 1} 组第 ${k - (groupOffsets[it.__g] ?? 0) + 1} 个元件` : `${at}第 ${k + 1} 个元件`
    // 不写 d：按屏幕上的字数和元件数给（以前一律 3 秒，全片一样长、节奏是平的）；配方有自己的长度；几组的按每组的字数加起来
    const dGiven = num(entry.d) !== undefined
    const itemsNow = Array.isArray(entry.items) ? (entry.items as Raw[]) : []
    const d =
      num(entry.d) ??
      (groups
        ? Math.round(groups.reduce((s, g, gi) => s + (g.sec ?? groupSec(itemsNow.filter((it) => it.__g === gi), gi === 0)), 0) * 100) / 100
        : autoShotSec(itemsNow))
    if (d < 0.3) errors.push(`${at}：d=${d} 太短（一镜至少 0.3 秒，建议 ${REEL_SHOT_SEC.min}–${REEL_SHOT_SEC.max}）`)
    const bgGiven = entry.bg !== undefined && entry.bg !== null && entry.bg !== ''
    const camGiven = entry.cam !== undefined && entry.cam !== null && entry.cam !== ''
    // 构图：字符串，或 { kind, side }；side 也可以写在镜头上
    const frameRaw = entry.frame && typeof entry.frame === 'object' ? (entry.frame as Raw) : { kind: entry.frame }
    let frame: string | undefined
    const frameVal = frameRaw.kind ?? frameRaw.key
    if (frameVal !== undefined && frameVal !== null && frameVal !== '') {
      const hit = resolveReelFrame(frameVal)
      if (!hit) errors.push(`${at}：没有构图「${String(frameVal)}」，有 ${REEL_FRAMES.map((f) => `${f.key} ${f.name}`).join(' / ')}`)
      else frame = hit
    }
    const sideRaw = str(frameRaw.side ?? entry.side)
    const side = /^(left|左)/i.test(sideRaw) ? 'left' : /^(right|右)/i.test(sideRaw) ? 'right' : undefined
    if (sideRaw && !side) errors.push(`${at}：side="${sideRaw}" 不认识（left / right）`)
    // 没写底：先占个位，排版时（reelFrames 的 layoutBoards）按配色档 + 构图配真实材质
    const bgRaw = entry.bg && typeof entry.bg === 'object' ? ({ ...(entry.bg as Raw) } as Raw) : { kind: str(entry.bg) || 'paper' }
    const bgKind = resolveReelBg(bgRaw.kind)
    if (!bgKind) errors.push(`${at}：没有底「${String(bgRaw.kind)}」，有 ${REEL_BGS.map((b) => b.key).join(' / ')}`)
    else bgRaw.kind = bgKind
    if (bgKind === 'asset' && !str(bgRaw.asset)) errors.push(`${at}：bg.kind="asset" 要给 bg.asset（assets 里声明的名字）`)
    // 真实深度生长的可选参数（只有 trans="grow" + 静态照片底会用；其余保留但不生效）
    if (bgRaw.depthGrow !== undefined && typeof bgRaw.depthGrow !== 'boolean') errors.push(`${at}：bg.depthGrow 要是 true / false`)
    const depthRange = (key: string, lo: number, hi: number): void => {
      const v = num(bgRaw[key])
      if (bgRaw[key] !== undefined && (v === undefined || v < lo || v > hi)) errors.push(`${at}：bg.${key}=${String(bgRaw[key])} 不合适（${lo}–${hi}）`)
    }
    depthRange('depthBands', 2, 6)
    depthRange('depthSpeed', 0.25, 4)
    depthRange('depthBlur', 0, 3)
    if (bgRaw.depthOrder !== undefined && bgRaw.depthOrder !== 'near' && bgRaw.depthOrder !== 'far') errors.push(`${at}：bg.depthOrder 只认 near（近处先）/ far（远处先）`)
    // 不写 cam 就是聚焦跟拍（这一套真正的运镜）；写了对象但没写 move 也按 focus
    const camRaw = entry.cam && typeof entry.cam === 'object' ? ({ ...(entry.cam as Raw) } as Raw) : { move: str(entry.cam) || 'focus' }
    const camMove = camRaw.move === undefined || camRaw.move === '' ? 'focus' : resolveReelCam(camRaw.move)
    if (!camMove) errors.push(`${at}：没有运镜「${String(camRaw.move)}」，有 ${REEL_CAMS.map((c) => c.key).join(' / ')}`)
    else camRaw.move = camMove
    const amount = num(camRaw.amount)
    if (camMove !== 'focus' && amount !== undefined && amount > 0.12) {
      errors.push(`${at}：cam.amount=${amount} 太大（匀速小运动在 0.03–0.08，上限 0.12）。要明显的推 / 摇用 move="focus"，让镜头跟着元件走`)
    }
    if (camMove === 'focus') {
      // 拷一份再规范化（曲线的中文名换成 key），不改调用方传进来的对象
      if (Array.isArray(camRaw.beats)) camRaw.beats = (camRaw.beats as unknown[]).map((b) => (b && typeof b === 'object' ? { ...(b as Raw) } : b))
      errors.push(...focusErrors(camRaw, at))
    }
    errors.push(...camExtraErrors(camRaw, at, d))
    let trans = 'cut'
    const transGiven = entry.trans !== undefined && entry.trans !== null && entry.trans !== ''
    if (transGiven) {
      const hit = resolveReelTrans(entry.trans)
      // flick 是之前读错参考片时加的（见 shared/reelScene.ts 的 REEL_TRANS 注释），名字留着认，换成甩镜
      if (hit) trans = hit
      else if (/flick|频闪/i.test(String(entry.trans))) trans = 'whip'
      else errors.push(`${at}：没有过渡「${String(entry.trans)}」，有 ${REEL_TRANS.map((x) => x.key).join(' / ')}（不写由程序轮着配）`)
    }
    // 两镜合成过渡的方向、整个过渡多长
    let dir: string | undefined
    if (entry.dir !== undefined && entry.dir !== null && entry.dir !== '') {
      const v = resolveReelTransDir(entry.dir)
      if (!v) errors.push(`${at}：dir="${String(entry.dir)}" 不认识（${REEL_TRANS_DIRS.join(' / ')}）`)
      else dir = v
    }
    const transSec = num(entry.transSec)
    if (entry.transSec !== undefined && (transSec === undefined || transSec < 0.2 || transSec > 3)) errors.push(`${at}：transSec=${String(entry.transSec)} 不合适（整个过渡多长，0.2–3 秒；不写按每种过渡自己的）`)
    // 第六版：形状过渡（dot / bloom / liquid）的颜色
    let transColor: string | undefined
    if (entry.transColor !== undefined && entry.transColor !== null && entry.transColor !== '') {
      if (!isReelColor(entry.transColor)) errors.push(`${at}：transColor="${String(entry.transColor)}" 不认识（颜色名 ${REEL_COLOR_NAMES.join(' / ')}，或 #rrggbb）`)
      else transColor = str(entry.transColor)
    }
    let whipDir: string | undefined
    if (entry.whipDir !== undefined) {
      const dir = resolveReelWhipDir(entry.whipDir)
      if (!dir) errors.push(`${at}：没有甩镜方向「${String(entry.whipDir)}」，有 ${REEL_WHIP_DIRS.join(' / ')}`)
      else whipDir = dir
    }
    const whipSec = num(entry.whipSec)
    if (whipSec !== undefined && (whipSec < 0.2 || whipSec > d * 0.8)) {
      errors.push(`${at}：whipSec=${whipSec} 不合适（0.2 秒到这镜长度的 80%；参考片甩进来约 0.8 秒）`)
    }
    if (i === 0 && trans === 'whip') {
      // 不算错：第一镜只有「甩进来」那半，片头这么用很常见
    }
    const items: Raw[] = []
    const rawItems = Array.isArray(entry.items) ? (entry.items as Raw[]) : []
    rawItems.forEach((rawIt, k) => {
      const it = { ...rawIt }
      const kind = resolveReelComp(it.kind)
      if (!kind) {
        errors.push(`${posOf(it, k)}：没有「${String(it.kind)}」，有 ${REEL_COMPS.map((c) => c.key).join(' / ')}`)
        return
      }
      it.kind = kind
      if (it.layer !== undefined) {
        const layer = resolveReelLayer(it.layer)
        if (!layer) errors.push(`${posOf(it, k)}：没有层「${String(it.layer)}」，有 ${REEL_LAYERS.map((l) => l.key).join(' / ')}`)
        else it.layer = layer
      }
      // 前景云的意义就是遮挡，层没写就按 over 来（写在 fg 上会被大字盖住，等于白做）
      if (kind === 'cloud' && it.layer === undefined) it.layer = 'over'
      if (it.enter !== undefined) {
        const enter = resolveReelEnter(it.enter)
        if (!enter) errors.push(`${posOf(it, k)}：没有入场「${String(it.enter)}」，有 ${REEL_ENTERS.map((e) => e.key).join(' / ')}`)
        else it.enter = enter
      }
      const where = `${posOf(it, k)}（${kind}）`
      if ((kind === 'title' || kind === 'tiles' || kind === 'sign' || kind === 'label' || kind === 'band' || kind === 'stamp') && !str(it.text)) {
        errors.push(`${where}：要给 text`)
      }
      // 第二版的元件：缺了就画不出东西的字段现在就报
      if (kind === 'counter' && num(it.value) === undefined) errors.push(`${where}：要给 value（滚到的那个数，比如 1.28e12 = 1.28 万亿）`)
      if (kind === 'badge' && num(it.value) === undefined && !str(it.text)) errors.push(`${where}：要给 value（涨跌幅，正数涨）或 text`)
      if ((kind === 'bars' || kind === 'compare') && !hasData(it.data, 1)) errors.push(`${where}：要给 data（[数] 或 [{ label, value }]）`)
      if (kind === 'line' && !hasData(it.data, 2)) errors.push(`${where}：要给 data（至少两个点：[数] 或 [{ label, value }]）`)
      if (kind === 'doc' && !str(it.title) && !str(it.body) && !str(it.asset)) errors.push(`${where}：title / body / asset（截图）至少给一样`)
      if (kind === 'map' && it.highlight === undefined && it.routes === undefined && it.route === undefined && it.pins === undefined && it.fit === undefined) {
        errors.push(`${where}：highlight / routes / pins / fit 至少给一样（不然是一张空地图）`)
      }
      if (kind === 'icons' && !(Array.isArray(it.names) && it.names.length) && !str(it.icon)) errors.push(`${where}：要给 names（Tabler 图标名数组）或 icon + count`)
      // 第六版：动态排版的元件
      const colorField = (key: string, extra?: string): void => {
        if (it[key] !== undefined && it[key] !== null && it[key] !== '' && !isReelColor(it[key])) {
          errors.push(`${where}：${key}="${String(it[key])}" 不认识（颜色名 ${REEL_COLOR_NAMES.join(' / ')}${extra ?? ''}，或 #rrggbb）`)
        }
      }
      if (kind === 'phrase') {
        if (!str(it.text)) errors.push(`${where}：要给 text（一句话：**大号强调色** *大号墨色* ~~划掉~~ 其余小号灰字，| 分行；中文要逐词出就用空格隔开）`)
        // 逐字 / 逐词写在 enter 上也认：换成 phrase 自己的 wordIn（phrase 本来就逐词出）
        if (it.enter === 'type' || it.enter === 'words') {
          if (it.wordIn === undefined) it.wordIn = it.enter === 'type' ? 'type' : 'blur'
          delete it.enter
        }
        if (it.wordIn !== undefined && !(REEL_PHRASE_INS as readonly string[]).includes(str(it.wordIn))) errors.push(`${where}：wordIn="${String(it.wordIn)}" 不认识（${REEL_PHRASE_INS.join(' / ')}）`)
        if (it.times !== undefined && !(Array.isArray(it.times) && (it.times as unknown[]).every((v) => num(v) !== undefined && (num(v) as number) >= 0))) {
          errors.push(`${where}：times 要是秒数数组（每个词从 delay 起第几秒出，≥ 0）；跟着旁白走就写 say，程序按转写的词时间戳填`)
        }
        if (it.box !== undefined && it.box !== false && it.box !== true && !isReelColor(it.box)) errors.push(`${where}：box="${String(it.box)}" 不认识（true / "white" / "black" / "accent" / #hex）`)
        for (const key of ['color', 'accent', 'mute', 'strikeColor']) colorField(key)
        const size = num(it.size)
        if (it.size !== undefined && (size === undefined || size < 0.02 || size > 0.3)) errors.push(`${where}：size=${String(it.size)} 不合适（大号词的字号，画面高的比例 0.02–0.3，默认 0.068）`)
      }
      if (kind === 'shape') {
        if (it.shape !== undefined && !(REEL_SHAPES as readonly string[]).includes(str(it.shape))) errors.push(`${where}：shape="${String(it.shape)}" 不认识（${REEL_SHAPES.join(' / ')}）`)
        if (it.morph !== undefined) {
          const m = it.morph && typeof it.morph === 'object' ? (it.morph as Raw) : null
          if (!m) errors.push(`${where}：morph 要是对象 { to: pill|rect|circle|dot, at, sec, w, h, size, color, text }`)
          else if (m.to !== undefined && !['pill', 'rect', 'circle', 'dot', 'ring'].includes(str(m.to))) errors.push(`${where}：morph.to="${String(m.to)}" 不认识（pill / rect / circle / dot）`)
          else if (m.color !== undefined && !isReelColor(m.color)) errors.push(`${where}：morph.color="${String(m.color)}" 不认识（颜色名或 #hex）`)
        }
        colorField('color')
        colorField('textColor')
      }
      if (kind === 'checklist') {
        const rows = Array.isArray(it.rows) ? (it.rows as unknown[]) : []
        if (!rows.length) errors.push(`${where}：要给 rows（["文字", { text, state: check|cross|empty, icon }]，最多 10 行）`)
        rows.forEach((r, j) => {
          if (r && typeof r === 'object') {
            const row = r as Raw
            if (!str(row.text)) errors.push(`${where}第 ${j + 1} 行：要给 text`)
            if (row.state !== undefined && !['check', 'cross', 'empty'].includes(str(row.state))) errors.push(`${where}第 ${j + 1} 行：state="${String(row.state)}" 不认识（check / cross / empty）`)
          } else if (!str(r)) errors.push(`${where}第 ${j + 1} 行：要是一行字或 { text, state, icon }`)
        })
        if (rows.length > 10) errors.push(`${where}：rows 最多 10 行（${rows.length} 行太挤了，拆成两镜）`)
        if (it.style !== undefined && it.style !== 'pill' && it.style !== 'box') errors.push(`${where}：style="${String(it.style)}" 不认识（pill 深色胶囊 / box 方框行）`)
        for (const key of ['accent', 'color', 'pill', 'checkColor', 'crossColor', 'titleColor', 'titleBox']) colorField(key)
      }
      if (kind === 'symbol') {
        if (it.symbol !== undefined && !(REEL_SYMBOLS as readonly string[]).includes(str(it.symbol))) errors.push(`${where}：symbol="${String(it.symbol)}" 不认识（${REEL_SYMBOLS.join(' / ')}）`)
        if (it.symbol === 'icon' && !/^[a-z0-9-]{1,60}$/.test(str(it.icon))) errors.push(`${where}：symbol:"icon" 要给 icon（Tabler 图标名，小写英文加连字符：chess-queen、home、plane…）`)
        colorField('color')
        colorField('ringColor')
      }
      if (it.treat === 'silhouette' || it.treat === '纯色剪影') colorField('tone')
      // 第七版：抠像主体的样式、换图、字里透画面、3D 透视 / 四角钉、UI 模拟（treat 先规范成 key，keepColor 要对着 "keep" 查）
      if (it.treat !== undefined) it.treat = resolveReelTreat(it.treat) ?? it.treat
      errors.push(...v7ItemErrors(it, kind, where, { d, bgKind: str(bgRaw.kind) }))
      // 第五版：设备屏幕、物件自己的动画
      if (kind === 'screen') {
        if (it.device !== undefined && it.device !== '') {
          const dv = resolveReelScreenDevice(it.device)
          if (!dv) errors.push(`${where}：没有机型「${String(it.device)}」，有 ${REEL_SCREEN_DEVICES.map((x) => `${x.key} ${x.name}`).join(' / ')}`)
          else it.device = dv
        }
        if (it.content !== undefined && it.content !== 'prev' && it.content !== 'next') errors.push(`${where}：content 只认 "prev"（上一镜的最后一张）/ "next"（下一镜的第一张）；放图片 / 视频用 asset`)
        if (!str(it.asset) && it.content === undefined) errors.push(`${where}：屏幕里要放东西 —— asset（图片 / 视频）或 content:"prev"`)
        // 自动 screen 转场只能用从第 0 秒就存在的设备；显式 slide / delay / say 不能被自动逻辑悄悄抹掉。
        it.__screenTimed = (it.enter !== undefined && it.enter !== 'none') || (num(it.delay) ?? 0) > 0 || Boolean(str(it.say))
      }
      if (it.anim !== undefined && it.anim !== null && it.anim !== '' && it.anim !== 'none') {
        const an = resolveReelAnim(it.anim)
        if (!an) errors.push(`${where}：没有动画「${String(it.anim)}」，有 ${REEL_ANIMS.map((a) => `${a.key} ${a.name}`).join(' / ')}`)
        else it.anim = an
        const animAt = num(it.animAt)
        if (it.animAt !== undefined && (animAt === undefined || animAt < 0 || animAt > d)) errors.push(`${where}：animAt=${String(it.animAt)} 不合适（这一镜第几秒开始，0–${r2(d)}）`)
        const count = num(it.count)
        if (it.anim === 'wave') {
          if (it.count !== undefined && (count === undefined || count < 0.3 || count > 6)) errors.push(`${where}：count=${String(it.count)} 不合适（飘动时是一屏几个波，0.3–6，默认 1.6）`)
        } else if (it.count !== undefined && kind !== 'icons' && kind !== 'cloud' && kind !== 'rain' && (count === undefined || count < 2 || count > 14)) errors.push(`${where}：count=${String(it.count)} 不合适（复制几张，2–14）`)
      } else if (it.anim !== undefined) delete it.anim
      if (it.blur !== undefined && kind !== 'mark') {
        const b = num(it.blur)
        if (b === undefined || b < 0 || b > 1.5) errors.push(`${where}：blur=${String(it.blur)} 不合适（虚焦 0–1.5；near 层默认 0.6）`)
      }
      if (kind === 'rain') {
        if (it.what !== undefined && !(REEL_RAIN_KINDS as readonly string[]).includes(str(it.what))) errors.push(`${where}：what="${String(it.what)}" 不认识，有 ${REEL_RAIN_KINDS.join(' / ')}`)
        if (it.what === 'asset' && !str(it.asset)) errors.push(`${where}：what="asset" 要给 asset`)
      }
      if (kind === 'mark') {
        if (it.to === undefined && (it.x === undefined || it.y === undefined)) errors.push(`${where}：要给 to（圈住第几个元件，从 0 数）或 x / y / w / h`)
        if (it.style !== undefined && !(REEL_MARK_STYLES as readonly string[]).includes(str(it.style))) errors.push(`${where}：style="${String(it.style)}" 不认识，有 ${REEL_MARK_STYLES.join(' / ')}`)
      }
      if (kind === 'arrow' && (it.from === undefined || it.to === undefined)) errors.push(`${where}：要给 from 和 to（元件序号或 { x, y }）`)
      if (kind !== 'arrow' && kind !== 'mark' && it.to !== undefined && !DIRS4.includes(str(it.to))) {
        errors.push(`${where}：to="${String(it.to)}" 不认识（出场 fly 往哪边飞：${DIRS4.join(' / ')}）`)
      }
      // 出场 / 待机 / 调色（中文名也认）
      if (it.out !== undefined && it.out !== null && it.out !== '' && it.out !== 'none' && it.out !== false) {
        const out = resolveReelExit(it.out)
        if (!out) errors.push(`${where}：没有出场「${String(it.out)}」，有 ${REEL_EXITS.map((e) => `${e.key} ${e.name}`).join(' / ')}`)
        else it.out = out
        const outAt = num(it.outAt)
        if (it.outAt !== undefined && (outAt === undefined || outAt < 0 || outAt > d)) errors.push(`${where}：outAt=${String(it.outAt)} 不合适（这一镜的第几秒开始走，0–${d}）`)
      } else if (it.out !== undefined) delete it.out
      if (it.idle !== undefined && it.idle !== 'auto') {
        const idle = resolveReelIdle(it.idle)
        if (!idle) errors.push(`${where}：没有待机动作「${String(it.idle)}」，有 ${REEL_IDLES.map((e) => e.key).join(' / ')}`)
        else it.idle = idle
      }
      if (it.treat !== undefined) {
        const treat = resolveReelTreat(it.treat)
        if (!treat) errors.push(`${where}：没有调色「${String(it.treat)}」，有 ${REEL_TREATS.map((e) => e.key).join(' / ')}`)
        else it.treat = treat
      }
      if (it.face !== undefined) {
        const face = kind === 'title' ? resolveReelTitleFace(it.face) : null
        if (kind !== 'title') errors.push(`${where}：face（字型）只有 title 有，${kind} 不认`)
        else if (!face) errors.push(`${where}：没有字型「${String(it.face)}」，有 ${REEL_TITLE_FACES.map((f) => `${f.key} ${f.name}`).join(' / ')}`)
        else it.face = face
      }
      if (it.say !== undefined && !str(it.say)) errors.push(`${where}：say 要是旁白里的一句原话（字符串）`)
      if (DISCLAIMER_TEXT.test(str(it.text))) {
        errors.push(
          `${posOf(it, k)}（${kind}）：「${str(it.text).slice(0, 20)}」是免责声明，不放进正片画面 —— ` +
          '要带的话收尾调 add_source_credits 传 disclaimer，只放在片尾资料来源卡上（设置里「片尾卡脚注」开着时按题材自动带）'
        )
      }
      if ((it.enter === 'type' || it.enter === 'words' || it.enter === 'scramble') && !(kind === 'title' || kind === 'label' || kind === 'band' || kind === 'ui')) {
        errors.push(`${posOf(it, k)}：${kind} 不能逐字 / 逐词 / 乱序拼出（只有 title / label / band / ui 能），换 pop / fly / write / none`)
      }
      // 第七版：飘动（anim:"wave"）的 from:"none" = 不钉边、整块飘
      if (kind !== 'arrow' && it.from !== undefined && !DIRS4.includes(str(it.from)) && !(it.anim === 'wave' && it.from === 'none')) {
        errors.push(`${posOf(it, k)}：from="${String(it.from)}" 不认识，有 bottom / top / left / right`)
      }
      items.push(it)
    })
    // 圈注 / 箭头引用的元件序号要在这一镜里（从 0 数，不能指自己）
    items.forEach((it, k) => {
      const refs = it.kind === 'mark' ? [['to', it.to]] : it.kind === 'arrow' ? [['from', it.from], ['to', it.to]] : []
      for (const [label, v] of refs) {
        const n = refIndex(v)
        if (n !== null && (n < 0 || n >= items.length || n === k)) {
          errors.push(`${posOf(it, k)}（${it.kind}）：${String(label)}=${n} 没有这个元件（元件从 0 数${typeof it.__g === 'number' ? '，组里按这一组数' : `，这一镜有 ${items.length} 个`}，不能指自己）`)
        }
      }
    })
    if (camMove === 'focus' && Array.isArray(camRaw.beats)) {
      ; (camRaw.beats as Raw[]).forEach((b, j) => {
        const to = b && typeof b === 'object' ? b.to : undefined
        const idx = typeof to === 'number' || /^\d+$/.test(String(to ?? '')) ? Number(to) : null
        if (idx !== null && (idx < 0 || idx >= items.length)) {
          errors.push(`${at}第 ${j + 1} 拍：to=${idx} 没有这个元件（元件从 0 数，这一镜有 ${items.length} 个）`)
        }
      })
    }
    // 推进物件 / 穿越 / 前景划过 / 匹配剪 / 碎裂：transFrom = 上一镜的元件序号。
    // 非 route 的老写法仍认顶层 from；route 的 from 是地名 / 坐标，不能重解释成元件序号。
    let from: number | undefined
    const transFrom = entry.transFrom !== undefined ? entry.transFrom : recipe === 'route' ? undefined : entry.from
    if (FROM_TRANS.has(trans) && transFrom !== undefined && transFrom !== null && transFrom !== '') {
      const n = refIndex(transFrom)
      const prevItems = shots[i - 1]?.items.length ?? 0
      if (n === null || n < 0 || (i > 0 && n >= prevItems)) errors.push(`${at}：transFrom=${String(transFrom)} 不对（上一镜的第几个元件，从 0 数，上一镜有 ${prevItems} 个）`)
      else from = n
    }
    // 匹配剪 / 画中画 / 万物生长 / 圆形展开：transTo = 这一镜的元件序号。
    // 非 route 的老写法仍认顶层 to；route 的 to 是地名 / 坐标。
    let to: number | undefined
    const transTo = entry.transTo !== undefined ? entry.transTo : recipe === 'route' ? undefined : entry.to
    if (TO_TRANS.has(trans) && transTo !== undefined && transTo !== null && transTo !== '') {
      const n = refIndex(transTo)
      if (n === null || n < 0 || n >= items.length) errors.push(`${at}：transTo=${String(transTo)} 不对（这一镜的第几个元件接过渡，从 0 数，这一镜有 ${items.length} 个）`)
      else to = n
    }
    if (trans === 'screen' && transGiven) {
      const screen = items.find((it) => it.kind === 'screen' && (it.content === 'prev' || !str(it.asset))) ?? items.find((it) => it.kind === 'screen')
      if (!screen) errors.push(`${at}：trans="screen"（画中画拉出）要这一镜有一个 screen 元件（content:"prev"，上一镜就在它的屏幕里）`)
      else if (screen.__screenTimed) errors.push(`${at}：trans="screen" 要设备从第 0 秒就在画面里；这个 screen 写了 enter / delay / say。去掉这些时序，或者换别的 trans（程序不会替你覆盖显式值）`)
    }
    if (entry.say !== undefined && !str(entry.say)) errors.push(`${at}：say 要是旁白里的一句原话（这一镜在说到它时切进来）`)
    if (bgRaw.treat !== undefined) {
      const treat = resolveReelTreat(bgRaw.treat)
      if (!treat) errors.push(`${at}：底的调色「${String(bgRaw.treat)}」不认识，有 ${REEL_TREATS.map((e) => e.key).join(' / ')}`)
      else bgRaw.treat = treat
    }
    // 第七版：一镜里换底、前景抠出来盖在字上
    errors.push(...v7BgErrors(bgRaw, at, d))
    shots.push({
      d,
      bg: bgRaw,
      cam: camRaw,
      trans,
      transGiven,
      ...(whipDir ? { whipDir } : {}),
      ...(whipSec !== undefined ? { whipSec } : {}),
      ...(dir ? { dir } : {}),
      ...(transSec !== undefined ? { transSec } : {}),
      ...(transColor ? { transColor } : {}),
      ...(from !== undefined ? { from } : {}),
      ...(to !== undefined ? { to } : {}),
      ...(str(entry.say) ? { say: str(entry.say) } : {}),
      ...(recipe ? { recipe } : {}),
      ...(frame ? { frame } : {}),
      ...(side ? { side } : {}),
      bgGiven,
      camGiven,
      dGiven,
      ...(groups ? { groups } : {}),
      items
    })
    total += d
  })
  if (!shots.length) errors.push('shots 是空的：至少给一镜 { d, bg, cam, items }')
  return { shots, errors, total }
}

// ── 跟着旁白的词：say:"原话" → 时间 ─────────────────────────────────

/**
 * 「元件跟着旁白的词出现」：元件上写 say:"原话"，按转写的词时间戳换成 delay（= 原话开口的时间 − 场景在时间线上的起点 − 这一镜的起点）；
 * 镜头上写 say 就是「这一镜在说到这句时切进来」—— 前一镜的 d 跟着改。模型数时间戳很不准（剪过几刀之后全错），交给程序算。
 * 要传 startSec（这个场景放在时间线第几秒）；render_mg_scene 默认就放回那里。原地改 shots，返回问题和说明。
 */
export function applySay(
  shots: Shot[],
  startSec: number | undefined,
  anchor: ReelSceneToolDeps['anchor']
): { errors: string[]; notes: string[]; total: number } {
  const errors: string[] = []
  const notes: string[] = []
  const wants: Array<{ quote: string; shot: number; item?: Raw; group?: number }> = []
  shots.forEach((s, i) => {
    if (s.say) wants.push({ quote: s.say, shot: i })
    // 大画布：组的 say = 镜头在说到这句时摇到这一组
    s.groups?.forEach((g, gi) => {
      if (g.say) wants.push({ quote: g.say, shot: i, group: gi })
    })
    for (const it of s.items) if (str(it.say)) wants.push({ quote: str(it.say), shot: i, item: it })
  })
  const total0 = shots.reduce((sum, s) => sum + s.d, 0)
  if (!wants.length) return { errors, notes, total: total0 }
  if (startSec === undefined) {
    errors.push('用了 say（跟着旁白的词出现）要传 startSec：这个场景放在时间线的第几秒（render_mg_scene 默认放回那里）')
    return { errors, notes, total: total0 }
  }
  if (!anchor) {
    errors.push('say 要按转写的词时间戳换算，这里拿不到转写（不在编辑器里调的？）—— 改用 delay 手写秒数')
    return { errors, notes, total: total0 }
  }
  // 按镜头先后、同一镜里镜头的 say 在组之前、组在元件之前（组 / 元件的时间要按这一镜的新起点算）
  const rank = (w: { item?: Raw; group?: number }): number => (w.item ? 2 : w.group !== undefined ? 1 : 0)
  const order = wants.map((w, k) => ({ ...w, k })).sort((a, b) => a.shot - b.shot || rank(a) - rank(b) || a.k - b.k)
  const found = anchor(order.map((w) => w.quote), { afterSec: Math.max(0, startSec - 0.5) })
  const timeOf = new Map<(typeof order)[number], number>()
  order.forEach((w, k) => {
    const r = found[k]
    if (!r || r.error || r.startSec === undefined) errors.push(`say「${w.quote.slice(0, 24)}」：${r?.error ?? '转写里找不到这句'}`)
    else timeOf.set(w, r.startSec - startSec)
  })
  if (errors.length) return { errors, notes, total: total0 }
  // ① 镜头的 say：这一镜从那一刻开始（改前一镜的 d）
  let starts = shots.map((_, i) => shots.slice(0, i).reduce((sum, s) => sum + s.d, 0))
  for (const w of order) {
    if (w.item || w.group !== undefined) continue
    const t = timeOf.get(w) as number
    if (w.shot === 0) {
      if (Math.abs(t) > 0.15) notes.push(`第 1 镜的 say 在场景起点之后 ${t.toFixed(2)} 秒：第一镜总是从场景起点开始，要对齐就把 startSec 改成 ${(startSec + t).toFixed(2)}`)
      continue
    }
    const prevStart = starts[w.shot - 1] as number
    const nd = Math.round((t - prevStart) * 100) / 100
    if (nd < 0.3) {
      errors.push(`第 ${w.shot + 1} 镜的 say「${w.quote.slice(0, 16)}」在 ${t.toFixed(2)} 秒，前一镜只剩 ${nd.toFixed(2)} 秒（至少 0.3）：检查镜头顺序和原话`)
      continue
    }
    const prev = shots[w.shot - 1] as Shot
    if (Math.abs(prev.d - nd) > 0.005) notes.push(`第 ${w.shot} 镜 d ${prev.d} → ${nd}（第 ${w.shot + 1} 镜在说到「${w.quote.slice(0, 12)}」时切进来）`)
    prev.d = nd
    // 时长由旁白定了：排版时不再按字数重排
    prev.dGiven = true
    starts = shots.map((_, i) => shots.slice(0, i).reduce((sum, s) => sum + s.d, 0))
  }
  // ② 组的 say：镜头在这一刻摇到这一组（这一镜里的秒）
  for (const w of order) {
    if (w.group === undefined || w.item) continue
    const t = timeOf.get(w) as number
    const shot = shots[w.shot] as Shot
    const at = Math.round((t - (starts[w.shot] as number)) * 100) / 100
    if (at < -0.05 || (shot.dGiven && at > shot.d - 0.3)) {
      errors.push(`第 ${w.shot + 1} 镜第 ${w.group + 1} 组的 say「${w.quote.slice(0, 16)}」在这一镜的 ${at.toFixed(2)} 秒，不在这一镜里（0–${shot.d}）：挪到对的那一镜，或者调这一镜的 d / say`)
      continue
    }
    const g = shot.groups?.[w.group]
    if (g) g.__at = Math.max(0, at)
  }
  // ③ 元件的 say：delay = 开口那一刻 − 这一镜的起点（组里的元件先记下这个秒数，排版时不再按「相对这一组」换算）
  for (const w of order) {
    if (!w.item) continue
    const t = timeOf.get(w) as number
    const shot = shots[w.shot] as Shot
    const delay = Math.round((t - (starts[w.shot] as number)) * 100) / 100
    if (delay < -0.05 || (shot.dGiven || !shot.groups ? delay > shot.d - 0.1 : false)) {
      errors.push(`第 ${w.shot + 1} 镜的元件 say「${w.quote.slice(0, 16)}」在这一镜的 ${delay.toFixed(2)} 秒，不在这一镜里（0–${shot.d}）：挪到对的那一镜，或者调这一镜的 d / say`)
      continue
    }
    if (typeof w.item.__g === 'number') w.item.__abs = Math.max(0, delay)
    else w.item.delay = Math.max(0, delay)
  }
  /**
   * ④ 动态排版（第六版）：写了 say 的 phrase，每个词按转写的词时间戳定时间（times，从这个元件出现起算；手写了 times 的不动）。
   * 参考片里每个词都是旁白念到它的那一刻出来的 —— 模型数不准时间，交给程序逐词对。对不上的词按前后两个对上的词插值；
   * 对上的不到一半（phrase 的字是改写过的、不是原话）就退回 wordSec 匀速，返回里说一声。
   */
  for (const w of order) {
    const it = w.item
    if (!it || it.kind !== 'phrase' || it.times !== undefined) continue
    const words = phraseWords(str(it.text))
    if (words.length < 2) continue
    const t0 = timeOf.get(w) as number
    const hits = anchor(words, { afterSec: Math.max(0, startSec + t0 - 0.25) })
    const rel: Array<number | undefined> = words.map((_, k) => {
      const h = hits[k]
      if (!h || h.error || h.startSec === undefined) return undefined
      const v = h.startSec - startSec - t0
      return v >= -0.15 && v <= 15 ? Math.max(0, v) : undefined
    })
    // 只留单调递增的那些（顺序找也可能跳到后面同一个词）
    let last = -1
    for (let k = 0; k < rel.length; k += 1) {
      const v = rel[k]
      if (v === undefined) continue
      if (v < last) rel[k] = undefined
      else last = v
    }
    const hitN = rel.filter((v) => v !== undefined).length
    if (hitN * 2 < words.length) {
      notes.push(`第 ${w.shot + 1} 镜的 phrase「${str(it.text).slice(0, 16)}」只有 ${hitN}/${words.length} 个词在转写里对上，按 wordSec 匀速出（phrase 写旁白原话里的词才能逐词对时间）`)
      continue
    }
    const per = num(it.wordSec) ?? 0.22
    const times: number[] = []
    for (let k = 0; k < rel.length; k += 1) {
      const v = rel[k]
      if (v !== undefined) {
        times.push(r3(v))
        continue
      }
      const prev = k > 0 ? (times[k - 1] as number) : 0
      let j = k + 1
      while (j < rel.length && rel[j] === undefined) j += 1
      const next = j < rel.length ? (rel[j] as number) : undefined
      times.push(r3(next === undefined ? prev + per : prev + (next - prev) / (j - k + 1)))
    }
    it.times = times
    notes.push(`第 ${w.shot + 1} 镜的 phrase「${str(it.text).slice(0, 16)}」${hitN}/${words.length} 个词按转写的词时间戳出`)
  }
  return { errors, notes, total: shots.reduce((sum, s) => sum + s.d, 0) }
}

/** phrase 的词（和引擎 reel.js 的 phraseLines 同一个切法：**词** / ~~词~~ / *词* 各算一个，其余按空格切；行首 < > 是对齐记号） */
export function phraseWords(text: string): string[] {
  const out: string[] = []
  for (const raw0 of text.split('|')) {
    const raw = raw0.trim().replace(/^[<>]\s*/, '')
    const re = /\*\*(.+?)\*\*|~~(.+?)~~|\*(.+?)\*|(\S+)/g
    let m: RegExpExecArray | null
    while ((m = re.exec(raw))) {
      const t = (m[1] ?? m[2] ?? m[3] ?? m[4] ?? '').replace(/\*/g, '').trim()
      if (t) out.push(t)
    }
  }
  return out
}

// ── 重样提醒 ───────────────────────────────────────────────────────

/**
 * 连续几镜都是同一个套路（最常见的：「大字 + 贴纸弹出 + 硬切」）时提醒，并给出换法。
 * 只提醒、不拦：有时候就是要排比。
 */
export function repetitionLint(shots: Shot[], prev?: { frames: string[] } | null): string[] {
  const out: string[] = []
  const sig = (s: Shot): string => {
    const kinds = new Set(s.items.map((it) => String(it.kind)))
    const main = s.items.find((it) => it.kind !== 'title' && it.kind !== 'cloud')
    const pattern = `${kinds.has('title') ? '大字' : '无大字'}+${main ? `${String(main.kind)}·${String(main.enter ?? (main.kind === 'sticker' ? 'pop' : 'auto'))}` : '无物件'}`
    return `${pattern}|${s.trans}`
  }
  const sigs = shots.map(sig)
  let i = 0
  while (i < sigs.length) {
    let j = i
    while (j + 1 < sigs.length && sigs[j + 1] === sigs[i]) j += 1
    if (j - i + 1 >= 3) {
      const [pattern, trans] = (sigs[i] as string).split('|')
      const readable = (pattern as string).replace('sticker·pop', '贴纸弹出').replace('sticker·fly', '贴纸飞入').replace('+', ' + ')
      out.push(
        `第 ${i + 1}–${j + 1} 镜连着 ${j - i + 1} 镜都是「${readable} + ${trans === 'cut' ? '硬切' : trans}」，看着像一个模子：` +
        '换一两镜 —— 先换构图（frame：满版场景配小字 / 字在物件后 / 纯字海报 / 俯拍桌面 / 分栏 / 特写）；' +
        '讲数字用 counter / recipe:"number"，讲对比用 recipe:"versus"，讲因果用 recipe:"chain"，引用新闻用 recipe:"quote"；' +
        '贴纸换 enter:"fly" / "rise"、加 out 镜内换图；中间插一个 trans:"zoomin"（推进物件）/ "page" / "tear" / "whip"'
      )
    }
    i = j + 1
  }
  const cuts = shots.filter((s, k) => k > 0 && s.trans === 'cut').length
  if (shots.length >= 4 && cuts >= Math.max(3, Math.ceil((shots.length - 1) * 0.6))) {
    out.push(
      `${shots.length - 1} 个切点里 ${cuts} 个是硬切：讲解要镜头连续 —— 换成 pass 前景划过 / through 穿越物件 / match 匹配剪 / screen 画中画 / defocus 虚焦 / push 推镜 / whip 甩镜，` +
      '图形转场（grow / cover / slice / blocks…）穿插；不写 trans 程序会轮着配（别传 autoTrans:false）'
    )
  }
  // 第五版：相邻两个切点同一种过渡（硬切除外）
  for (let k = 2; k < shots.length; k += 1) {
    const a = shots[k - 1] as Shot
    const b = shots[k] as Shot
    if (a.trans !== 'cut' && a.trans === b.trans) out.push(`第 ${k}、${k + 1} 镜连着用「${REEL_TRANS.find((x) => x.key === b.trans)?.name ?? b.trans}」过渡：相邻两个切点换一种接法`)
  }
  // 物件自己不动
  const objects = shots.flatMap((s) => s.items.filter((it) => it.kind === 'sticker' || it.kind === 'screen'))
  if (shots.length >= 4 && objects.length >= 3 && !objects.some((it) => it.anim)) {
    out.push(
      `${objects.length} 个物件进场以后都不动：给它们 anim —— 钱 fan 扇形展开、越来越多 stack 叠高、暴涨 burst 炸开、贵 / 新品 shine 扫光、提醒 ring 波纹、最重要 glow 光晕、车 cross 横穿…（见 reel_scene_reference 的「物件动画」）`
    )
  }
  // 画面太空：一组只有字、没有一个画面（名词没配素材）
  const VISUAL = new Set(['sticker', 'screen', 'doc', 'map', 'bars', 'line', 'compare', 'icons', 'rain', 'counter', 'tiles'])
  const empty: string[] = []
  shots.forEach((s, k) => {
    const groups = s.groups?.length ? s.groups.length : 1
    for (let g = 0; g < groups; g += 1) {
      const its = s.groups?.length ? s.items.filter((it) => it.group === g || it.__g === g) : s.items
      if (s.frame === 'type' || (s.groups?.[g] as Raw | undefined)?.frame === 'type') continue
      if (its.length && !its.some((it) => VISUAL.has(String(it.kind)))) empty.push(groups > 1 ? `第 ${k + 1} 镜第 ${g + 1} 组` : `第 ${k + 1} 镜`)
    }
  })
  if (empty.length >= 2) {
    out.push(
      `${empty.slice(0, 6).join('、')}${empty.length > 6 ? ` 等 ${empty.length} 处` : ''}只有字没有画面：这句话里的名词 / 形容词配上东西（物件贴纸、照片卡、屏幕、视频、图标、数字），` +
      '纯字海报（frame:"type"）除外'
    )
  }
  // 第五版：素材密度。排除纯字海报；满版真实照片的底也算一个画面。四组以上、平均每组不到 1.4 个视觉素材就提醒（不拦）。
  let visualGroups = 0
  let visualCount = 0
  shots.forEach((s) => {
    const groups = s.groups?.length ? s.groups.length : 1
    for (let g = 0; g < groups; g += 1) {
      const frame = s.groups?.length ? String((s.groups[g] as Raw | undefined)?.frame ?? '') : String(s.frame ?? '')
      if (frame === 'type') continue
      const its = s.groups?.length ? s.items.filter((it) => it.group === g || it.__g === g) : s.items
      const n = its.filter((it) => VISUAL.has(String(it.kind))).length + (frame === 'full' && s.bg?.kind === 'asset' ? 1 : 0)
      visualGroups += 1
      visualCount += n
    }
  })
  if (visualGroups >= 4 && visualCount / visualGroups < 1.4) {
    out.push(
      `${visualGroups} 组画面一共只有 ${visualCount} 个素材（平均 ${r2(visualCount / visualGroups)} 个）：素材太少。旁白里的名词和形容词都要体现，一组放一个主体 + 一两个陪衬；` +
      '形容词别只写成字，「贵」给 shine 扫光 / 奢品细节，「暴涨」给 burst / 图表，「危险」给 shake + 红色 ring，「新」给 sparkle'
    )
  }
  const noData = shots.every((s) => !s.items.some((it) => ['counter', 'bars', 'line', 'compare', 'badge', 'map', 'doc', 'icons'].includes(String(it.kind))))
  if (shots.length >= 5 && noData) out.push('全片没有一个数据 / 地图 / 新闻卡：旁白里有数字、地名、报道的那几句，换成 counter / bars / map / doc 更有信息量')
  out.push(...compositionLint(shots, prev))
  return out
}

/**
 * 构图层面的重样（「风格 ≠ 模板」那一套）：构图、大字的位置和字型、底、时长、遮挡云、入场。
 * 只提醒、不拦 —— 排比（同一个东西换背景连着几镜）是故意的就留着。
 */
function compositionLint(shots: Shot[], prev?: { frames: string[] } | null): string[] {
  const out: string[] = []
  const n = shots.length
  const frames = shots.map((s) => s.frame ?? '')
  const real = (f: string): boolean => Boolean(f) && f !== 'custom' && f !== 'recipe'
  // ① 连着 3 镜以上同一个构图
  for (let i = 0; i < n;) {
    let j = i
    while (j + 1 < n && frames[j + 1] === frames[i]) j += 1
    if (real(frames[i] as string) && j - i + 1 >= 3) {
      out.push(
        `第 ${i + 1}–${j + 1} 镜都是「${frameName(frames[i] as string)}」构图：换一两镜的构图（满版场景配小字 / 字在物件后 / 纯字海报 / 俯拍桌面 / 分栏 / 特写…）。` +
        '要是故意做排比（同一个东西连着换背景）就留着'
      )
    }
    i = j + 1
  }
  // ② 一个构图占了一半以上
  const counts = new Map<string, number>()
  for (const f of frames) if (real(f)) counts.set(f, (counts.get(f) ?? 0) + 1)
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]
  if (n >= 5 && top && top[1] / n > 0.5) out.push(`${n} 镜里 ${top[1]} 镜是「${frameName(top[0])}」：一个构图别超过三分之一，其余换成别的摆法`)
  // ③ 大字全在同一个高度（引擎默认 0.2：不写 y 就全在上面）；大画布上后几组隔着整格，按组里的高度算
  const local = (y: number): number => y - Math.round((y - 0.5) / GROUP_STEP) * GROUP_STEP
  const titleY = shots
    .map((s) => s.items.find((it) => it.kind === 'title'))
    .filter((it): it is Raw => Boolean(it))
    .map((it) => (typeof it.y === 'number' ? local(it.y) : 0.2))
  const bucket = (y: number): string => (y < 0.3 ? '上方' : y < 0.6 ? '中间' : '下方')
  if (titleY.length >= 4 && new Set(titleY.map(bucket)).size === 1) {
    out.push(`${titleY.length} 镜的大字全在画面${bucket(titleY[0] as number)}：有的压在物件后面、有的放到下三分之一、有的缩到角上，或者整屏只有字`)
  }
  // ④ 大字只有一种字型
  const faces = shots.flatMap((s) => s.items.filter((it) => it.kind === 'title').map((it) => String(it.face ?? 'block')))
  if (faces.length >= 5 && new Set(faces).size === 1) {
    out.push(
      `${faces.length} 处大字全是同一种字型（${faces[0]}）：一条片子两三种轮着用 —— 整句用 flat 粗黑平涂、人名年代用 serif 衬线、一句感慨用 script 手写、` +
      '转折用 boxed 实心底块（见 reel_scene_reference 的「字型」）'
    )
  }
  // ⑤ 时长都差不多
  const ds = shots.map((s) => s.d)
  if (n >= 4 && Math.max(...ds) - Math.min(...ds) < 0.5) {
    const lo = r2(Math.min(...ds))
    const hi = r2(Math.max(...ds))
    out.push(`每镜都是 ${lo === hi ? lo : `${lo}–${hi}`} 秒，节奏是平的：跟着话走 —— 一句短话 1.2–2 秒、要让人看清的 3–5 秒（用 say 对齐旁白）`)
  }
  // ⑥ 同一种底连着用
  for (let i = 0; i < n;) {
    const key = (s: Shot): string => {
      const kind = str(s.bg?.kind)
      return kind === 'asset' ? `asset:${str(s.bg.asset)}` : kind
    }
    const k0 = key(shots[i] as Shot)
    let j = i
    while (j + 1 < n && key(shots[j + 1] as Shot) === k0) j += 1
    if (k0 && j - i + 1 >= 3) out.push(`第 ${i + 1}–${j + 1} 镜都坐在同一个底上（${k0.replace('asset:', '素材 ')}）：换一下材质 / 颜色，或者换一张底图`)
    i = j + 1
  }
  // ⑦ 遮挡云每镜都有
  const clouds = shots.filter((s) => s.items.some((it) => it.kind === 'cloud')).length
  if (clouds >= 3 && clouds / n > 0.5) out.push(`${clouds} 镜都压了前景云：遮挡是点缀，一条片子两三次就够，别的镜头用别的层次（字在物件后、物件出画、照片卡叠在一起）`)
  // ⑧ 主角全是同一种入场
  const enters = shots
    .map((s) => s.items.find((it) => it.kind === 'sticker'))
    .filter((it): it is Raw => Boolean(it))
    .map((it) => String(it.enter ?? 'pop'))
  if (enters.length >= 4 && new Set(enters).size === 1) {
    out.push(`${enters.length} 个主角物件全是「${enters[0]}」进场：换着来（drop 掉落 / slam 砸下 / deal 发牌 / flip 翻入 / unfold 展开 / swing 摆入 / emerge 冒出 / zoom 由远及近 / stick 拍上 / develop 显影 / 镜头摇过去找它 / 镜内换图 out）`)
  }
  // ⑨ 和上一个场景一个样
  if (prev && prev.frames.length) {
    const mine = frames.filter(real)
    const theirs = prev.frames.filter(real)
    if (mine.length >= 3 && mine.join('|') === theirs.join('|')) out.push('这个场景的构图顺序和上一个场景一模一样：同一条片子的几个场景别按一个顺序排')
    else if (real(frames[0] as string) && frames[0] === prev.frames[prev.frames.length - 1]) {
      out.push(`这个场景第 1 镜和上一个场景最后一镜都是「${frameName(frames[0] as string)}」：两个场景接在一起时这两镜是挨着的，换一个`)
    }
  }
  return out
}

/** 最近几个 Vox2 场景用过的构图（跨场景比重样；只在内存里，换工程 / 重启就清） */
const recentScenes: Array<{ id: string; frames: string[] }> = []
function rememberScene(id: string, frames: string[]): void {
  const at = recentScenes.findIndex((s) => s.id === id)
  if (at >= 0) recentScenes.splice(at, 1)
  recentScenes.push({ id, frames })
  if (recentScenes.length > 6) recentScenes.shift()
}
function previousScene(excludeId: string): { frames: string[] } | null {
  for (let i = recentScenes.length - 1; i >= 0; i -= 1) {
    const s = recentScenes[i]
    if (s && s.id !== excludeId) return s
  }
  return null
}

// ── 每镜 3 张拼成一条（给模型看「动起来」的样子）──────────────────

/** 引擎挑的每镜几张（reel.js 的 sampleSetsOf）：大画布的镜头是每组落稳那一刻各一张，labels 是每张对着哪一组 */
export type SampleSet = { shot: number; times: number[]; calm: number; labels?: string[] }

/**
 * 每镜的 3 张（进场 / 运动中 / 停稳）横着拼成一条、4 条一张大图：模型一眼看到每一镜「怎么进来、镜头往哪推、停在哪」。
 * 每张左上角标「第几镜 · 第几秒」，停稳的那张标「停稳」—— 前两张带运动模糊是正常的，判断字清不清楚看停稳那张。
 * labelOf 给了就用它标每一张（动态文字按「第几段 · 落稳 / 整块」标）。拼不了（没有 DOM / 解码失败）就原样返回。
 */
export async function contactSheets(
  images: AgentImagePart[],
  times: number[],
  sets: SampleSet[],
  labelOf?: (set: SampleSet, t: number, col: number) => string
): Promise<{ images: AgentImagePart[]; stitched: boolean }> {
  if (!sets.length || typeof document === 'undefined' || typeof createImageBitmap !== 'function') return { images, stitched: false }
  try {
    const bitmaps = await Promise.all(
      images.map(async (im) => {
        const bytes = Uint8Array.from(atob(im.data), (c) => c.charCodeAt(0))
        return createImageBitmap(new Blob([bytes], { type: im.mime }))
      })
    )
    const byTime = new Map<number, ImageBitmap>()
    times.forEach((t, k) => {
      const bm = bitmaps[k]
      if (bm) byTime.set(Math.round(t * 100) / 100, bm)
    })
    const strips = sets
      .map((g) => ({ g, frames: g.times.map((t) => ({ t, bm: byTime.get(Math.round(t * 100) / 100) })).filter((f) => f.bm) }))
      .filter((s) => s.frames.length)
    if (!strips.length) return { images, stitched: false }
    const fw = (strips[0]?.frames[0]?.bm as ImageBitmap).width
    const fh = (strips[0]?.frames[0]?.bm as ImageBitmap).height
    const gap = 6
    const out: AgentImagePart[] = []
    for (let s0 = 0; s0 < strips.length; s0 += 4) {
      const group = strips.slice(s0, s0 + 4)
      const cv = document.createElement('canvas')
      cv.width = fw * 3 + gap * 2
      cv.height = group.length * fh + (group.length - 1) * gap
      const g = cv.getContext('2d')
      if (!g) return { images, stitched: false }
      g.fillStyle = '#101010'
      g.fillRect(0, 0, cv.width, cv.height)
      group.forEach((row, r) => {
        row.frames.forEach((f, c) => {
          const x = c * (fw + gap)
          const y = r * (fh + gap)
          g.drawImage(f.bm as ImageBitmap, x, y, fw, fh)
          const calm = Math.abs(f.t - row.g.calm) < 0.006
          const group = row.g.labels?.[row.g.times.indexOf(f.t)]
          const label = labelOf
            ? labelOf(row.g, f.t, c)
            : `第 ${row.g.shot + 1} 镜 · ${f.t.toFixed(2)}s${group ? ` · ${group}落稳` : calm ? ' · 停稳' : c === 0 ? ' · 进场' : ' · 运动中'}`
          const size = Math.max(12, Math.round(fh * 0.035))
          g.font = `700 ${size}px "Microsoft YaHei", sans-serif`
          const tw = g.measureText(label).width
          g.fillStyle = calm ? 'rgba(20,120,60,0.85)' : 'rgba(0,0,0,0.7)'
          g.fillRect(x + 6, y + 6, tw + size * 0.8, size * 1.5)
          g.fillStyle = '#ffffff'
          g.textBaseline = 'middle'
          g.fillText(label, x + 6 + size * 0.4, y + 6 + size * 0.75)
        })
      })
      const url = cv.toDataURL('image/jpeg', 0.82)
      out.push({ mime: 'image/jpeg', data: url.slice(url.indexOf(',') + 1) })
    }
    for (const bm of bitmaps) bm.close()
    return { images: out, stitched: true }
  } catch {
    return { images, stitched: false }
  }
}

// ── 地图合规预检 ────────────────────────────────────────────────────

/** 国界不是中国标准画法的那几个（没装 china 数据包时不能高亮、不能当取景对象） */
const CHINA_RELATED = /中国|中华|台湾|臺灣|香港|澳门|澳門|印度|藏南|阿克赛钦|南海|钓鱼岛|china|taiwan|hong ?kong|macau|macao|india|^(cn|tw|hk|mo|in)$/i

/** 地图元件里高亮 / 取景到了中国、台湾、港澳、印度：要 china 数据包（标准国界 + 南海诸岛） */
export function mapComplianceIssues(shots: Shot[]): string[] {
  const names: string[] = []
  shots.forEach((s, i) => {
    for (const it of s.items) {
      if (it.kind !== 'map') continue
      const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v])
      for (const v of [...list(it.highlight), ...(it.fit === 'world' ? [] : list(it.fit))]) {
        if (typeof v === 'string' && CHINA_RELATED.test(v.trim())) names.push(`第 ${i + 1} 镜「${v.trim()}」`)
      }
    }
  })
  return [...new Set(names)]
}

/** 场景里用到地图了没有（用到才带 d3 / geo.js） */
const usesMap = (shots: Shot[]): boolean => shots.some((s) => s.items.some((it) => it.kind === 'map'))

// ── 字幕带 ──────────────────────────────────────────────────────────

/**
 * 字幕带的上沿往上一点 → 场景安全区的下沿（画面高的比例）。
 * 时间线上已经有字幕就按它们算（取偏高的那一成，个别抬高的不算）；还没有就按默认字幕（中心 86%、一行）留 ——
 * Vox2 的流程是先搭场景、最后才上字幕，等字幕上了再挪就晚了。夹在 0.55–0.82：再往下是平台按钮区。
 */
export function captionSafeBottom(project: Project): { bottom: number; from: string } {
  const timeline = getTimeline(project)
  const byId = new Map(project.assets.map((asset) => [asset.id, asset]))
  const tops: number[] = []
  for (const clip of timeline.clips) {
    const asset = byId.get(clip.assetId)
    if (!asset || asset.kind !== 'subtitle' || clip.hidden) continue
    const params = clip.subtitle?.params as Record<string, unknown> | undefined
    tops.push(subtitleBand(params, asset.name, project.width, project.height).top)
  }
  tops.sort((a, b) => a - b)
  const top = tops.length ? (tops[Math.floor(tops.length * 0.1)] as number) : subtitleBand(undefined, '默认一行字幕八个字', project.width, project.height).top
  return {
    bottom: Math.round(Math.min(0.82, Math.max(0.55, top - 0.02)) * 1000) / 1000,
    from: tops.length ? `按时间线上 ${tops.length} 条字幕的位置` : '时间线上还没字幕，按默认字幕位置（中心 86%）留'
  }
}

// ── 排版检查的结果 ───────────────────────────────────────────────────

type LayoutIssue = ReturnType<ReelEngine['layoutReport']>[number]

/** 每一类退回的问题怎么改（只列这一次出现了的） */
const LAYOUT_FIX: Record<string, string> = {
  cut:
    '切字（字有一截在画外）：去掉这个元件手写的 x / y / size，让程序按构图摆（按真宽折行、缩字）；字太长就删短，或拆成两张 label；' +
    '是镜头推得太近，就把这一组的 view 换成 "fit" / "wide"',
  face:
    '压脸：字和卡片别盖在人脸上 —— 换构图（frame:"side" 左右分栏、"behind" 字在人后面）或换 side；' +
    '也可以把人像放小、换一张脸不在正中的图，或者让人像站在字前面（人像 layer:"fg"、字 layer:"mid"）',
  overlap: '字叠字：两段字落在同一个地方 —— 去掉手写的 x / y 让程序按构图摆，或者拆成两组（groups），镜头摇过去再出下一段',
  fit: '放不下（缩到最小字号还超宽）：字删短、拆成两段（一张 label 一句），或者挪到下一组',
  time: '组没时间：这一组开始得太晚 —— 去掉这一镜的 d 让程序按组排，或者把 say / at 往前挪、把这一组挪到下一镜'
}

/**
 * 排版检查的结果 → 给模型看的话：block（退回）、warn（提醒）、fixes（这一次出现了的那几类怎么改）。
 * 位置按模型写的口径报：写了 groups 的报「第几镜第几组第几个元件」，没写的报「第几镜第几个元件」（都从 1 数）。
 * 「放不下」和同一个元件的「切字」是一回事，只报前一个。
 */
export function layoutVerdict(
  shots: Array<{ items: Raw[] }>,
  wroteGroups: boolean[],
  report: LayoutIssue[],
  boardIssues: BoardIssue[]
): { block: string[]; warn: string[]; fixes: string[] } {
  const where = (si: number, group: number | undefined, item: number | undefined): string => {
    const items = shots[si]?.items ?? []
    const grouped = Boolean(wroteGroups[si]) && typeof group === 'number'
    let pos = `第 ${si + 1} 镜`
    if (grouped) pos += `第 ${(group as number) + 1} 组`
    if (typeof item === 'number' && item >= 0) {
      const first = grouped ? Math.max(0, items.findIndex((it) => it.group === group)) : 0
      pos += `第 ${item - first + 1} 个元件`
    }
    return pos
  }
  const block: string[] = []
  const warn: string[] = []
  const kinds = new Set<string>()
  const fitted = new Set<string>()
  for (const b of boardIssues) {
    kinds.add(b.what)
    if (b.what === 'fit') {
      fitted.add(`${b.shot}|${b.item}`)
      block.push(`${where(b.shot, b.group, b.item)}（${b.kind}「${b.text}」）缩到最小字号也放不下：要 ${b.need}px 宽，这里只有 ${b.max}px`)
    } else {
      block.push(`第 ${b.shot + 1} 镜第 ${(b.group ?? 0) + 1} 组 ${b.need} 秒才开始，这一镜只有 ${b.max} 秒（最后一组至少要停 1.2 秒）`)
    }
  }
  for (const r of report) {
    const pos = `${where(r.shot, r.group, r.item)}（${r.kind ?? ''}「${r.text ?? ''}」）`
    const at = typeof r.at === 'number' ? `场景 ${r.at.toFixed(2)} 秒` : ''
    const pct = typeof r.amount === 'number' ? Math.round(r.amount * 100) : 0
    if (r.what === 'cut') {
      if (fitted.has(`${r.shot}|${r.item}`)) continue
      block.push(`${pos}在${at}被画框切掉 ${pct}%（${r.side ?? ''}边出画）`)
    } else if (r.what === 'face') block.push(`${pos}在${at}压在${r.with ?? '人脸'}上`)
    else if (r.what === 'overlap') block.push(`${pos}在${at}和${r.with ?? '另一段字'}叠在一起（重了 ${pct}%）`)
    else if (r.what === 'subject') warn.push(`${pos}在${at}压在${r.with ?? '主体'}中间（盖住它 ${pct}%）：主体是重点的话把字挪开一点`)
    else if (r.what === 'caption') warn.push(`${pos}在${at}伸进字幕带 ${pct}% 个画面高（画的时候会被挪上来）`)
    else if (r.text) warn.push(`排版检查：${r.text}`)
    if (r.block && LAYOUT_FIX[r.what]) kinds.add(r.what)
  }
  return { block, warn, fixes: [...kinds].map((k) => LAYOUT_FIX[k] as string) }
}

/**
 * 程序画的底（纯色卡 / 放射光芒 / 波纹 / 两色 / 黑板 / 聚光）用了几镜：全片都是就退回，过半提醒。
 * 用户：「有问题的是全部都使用代码编写的底」「总之不要全部都使用代码编写的底」—— 程序底是点名才用的点缀，底默认是真实照片和材质。
 */
export function programBgLint(shots: Array<{ bg: Raw }>, look?: string): { block?: string; warn?: string; fix: string } {
  // 动态排版风（第六版）的底本来就是程序画的影棚 / 纯色 / 两色：那一路的规矩就是极简底，不算
  if (look === 'kinetic') return { fix: '' }
  const fix =
    '底换成真实的：大部分镜头的 bg 不写（程序按配色档配真实材质：牛皮纸 / 软木 / 木桌 / 大理石 / 亚麻 / 天空…），' +
    '或者写材质 key、写 { kind:"asset", asset } 用场景照片；程序底（card / burst / ripple / split / chalk / spot）一条片子点一两镜就够'
  const used = shots.map((s) => str(s.bg?.kind)).filter((k) => REEL_PROGRAM_BGS.has(k))
  const kinds = [...new Set(used)].join(' / ')
  if (shots.length >= 2 && used.length === shots.length) return { block: `${shots.length} 镜全是程序画的底（${kinds}）`, fix }
  if (used.length >= 2 && used.length * 2 > shots.length) return { warn: `${shots.length} 镜里 ${used.length} 镜是程序画的底（${kinds}）：${fix}`, fix }
  return { fix }
}

// ── 主流程 ──────────────────────────────────────────────────────────

async function makeScene(args: Raw, deps: ReelSceneToolDeps): Promise<AgentToolResult> {
  const state = useEditor.getState()
  const project = state.project
  const sceneId = str(args.sceneId)

  const look = resolveReelSceneLook(args.look) ?? 'scrapbook'
  const normalized = normalizeShots(args.shots)
  const { shots, errors } = normalized
  if (errors.length) return fail(`镜头表有 ${errors.length} 处问题，一处都没落地`, { 问题: errors.slice(0, 12) })

  // 跟着旁白的词：say → delay / 镜头长度（要知道这个场景放在时间线第几秒）
  const startSec = num(args.startSec)
  if (startSec !== undefined && startSec < 0) return fail(`startSec=${startSec} 不对：场景放在时间线的第几秒（≥ 0）`)
  const said = applySay(shots, startSec, deps.anchor)
  if (said.errors.length) return fail(`跟着旁白的词（say）有 ${said.errors.length} 处没对上，一处都没落地`, { 问题: said.errors.slice(0, 12) })
  /**
   * 种子跟着内容走：以前不传就是同一个数，每个场景、每一镜的随机（云、绒毛、角度）都一样。
   * 构图（reelFrames）也用它挑摆法 —— 同样的镜头表同一个结果，换了文案就换一套。
   */
  const seed = num(args.seed) ?? contentSeed(args.shots)

  // 地图合规：高亮 / 取景到中国、台湾、港澳、印度要 china 数据包（标准国界 + 南海诸岛），没装就先问用户
  const chinaNames = mapComplianceIssues(shots)
  if (chinaNames.length) {
    const packs = typeof window.desktop.mgDataList === 'function' ? await window.desktop.mgDataList().catch(() => []) : []
    if (!packs.some((p) => p.id === 'china' && p.installed)) {
      return fail(`地图里高亮 / 取景到了 ${chinaNames.slice(0, 4).join('、')}：没装 china 数据包时这些国界不是中国标准画法，不能高亮、不能当取景对象`, {
        怎么办:
          '先跟用户说清楚要下载 china 数据包（mg_data action=list 看大小、来源、许可），用户同意了 mg_data action=install pack=china，再调一次；' +
          '或者不高亮它们（只给 routes / pins，用 [经, 纬] 坐标），地图只画海陆轮廓'
      })
    }
  }


  // 素材：{ 名字: assetId } → kb-media 地址（和 write_mg_scene 同一条路）
  const assetIds: Record<string, string> = {}
  const rawAssets = args.assets && typeof args.assets === 'object' ? (args.assets as Raw) : {}
  for (const [key, value] of Object.entries(rawAssets)) assetIds[key] = str(value)
  const assetUrls: Record<string, string> = {}
  /**
   * 素材**图片和视频都收**（第五版。用户：「之前把视频素材给禁用了，现在也支持视频素材」）：
   * 视频可以当底（静音、填满）、当贴纸（按照片卡放一段在播的画面）、放进 screen 的屏幕里；in = 从第几秒播、loop 循环。
   * media:"image" = 这一次只收图片（模型自己想限制时用）。
   */
  const media = args.media === 'image' || args.media === 'video' ? args.media : 'any'
  const videoKeys: string[] = []
  /** 放行了的视频素材名：交给 reel.js 用 <video> 逐镜对齐着画（图片走 <img>） */
  const videoAssets: string[] = []
  for (const [key, id] of Object.entries(assetIds)) {
    const asset = project.assets.find((a) => a.id === id)
    if (!asset) return fail(`assets.${key}：素材库里没有「${id}」（list_assets 查 id）`)
    if (asset.kind !== 'image' && asset.kind !== 'video') return fail(`assets.${key}：「${asset.name}」是 ${asset.kind}，场景里只能用图片或视频`)
    if (asset.kind === 'video' && media === 'image') videoKeys.push(`${key}（${asset.name}）`)
    if (asset.kind === 'video') videoAssets.push(key)
    assetUrls[key] = window.desktop.toMediaUrl(asset.path)
  }
  if (videoKeys.length) {
    return fail(`传了 media:"image"（这一次只收图片），assets 里却有 ${videoKeys.length} 条是视频：${videoKeys.slice(0, 6).join('、')}`, {
      怎么办: '要用视频就去掉 media（默认图片、视频都收）；只想用图片就把这几条换成图片'
    })
  }
  if (videoAssets.length > 8) {
    return fail(`这一段声明了 ${videoAssets.length} 条不同的视频素材，最多 8 条（每条最多两个解码槽；再多会让首帧内存和解码器峰值过高）`, {
      怎么办: '保留最对题的 8 条；其余镜头用静态照片 / 透明 PNG / 内置材质，或拆成两个 make_reel_scene 场景'
    })
  }
  // 元件 / 底里引用了但没声明的素材名：现在就报，别等渲完才发现那一层是空的
  const declared = new Set(Object.keys(assetIds))
  const missing = new Set<string>()
  for (const shot of shots) {
    if (shot.bg.kind === 'asset' && !declared.has(str(shot.bg.asset))) missing.add(str(shot.bg.asset))
    // 第七版：换底 / 换图 / 字里透的画面也是素材名
    for (const name of v7BgAssets(shot.bg)) if (!declared.has(name)) missing.add(name)
    for (const it of shot.items) {
      if (str(it.asset) && !declared.has(str(it.asset))) missing.add(str(it.asset))
      const refs = v7ItemAssets(it)
      for (const name of [...refs.swap, ...refs.fill]) if (!declared.has(name)) missing.add(name)
    }
  }
  if (missing.size) return fail(`这些素材名在 assets 里没声明：${[...missing].join('、')}（assets={{ 名字: assetId }}）`)
  // 第七版：整屏覆盖层（窗格光影 / 色差 / 网点 / 细条纹）
  const overlayErrors = v7OverlayErrors(args.overlay)
  if (overlayErrors.length) return fail(`overlay 有 ${overlayErrors.length} 处问题`, { 问题: overlayErrors.slice(0, 8) })

  /**
   * 第七版：抠像（复用程序的 AI 抠像 / SAM 自定义抠像 / 视频 AI 抠像，见 reelMatte）——
   * sticker.matte、破框（frame:"circle" + popOut）、bg.front。放在贴纸按颜色抠图之前：抠好的换了名字，后面那一步不再动它。
   */
  const matteAspects: Record<string, number> = {}
  const mattes = await applyReelMattes(shots, { project, assetIds, assetUrls, aspects: matteAspects, videoAssets, fps: project.fps })
  if (videoAssets.length > 8) {
    return fail(`抠出来的透明视频算上，这一段要开 ${videoAssets.length} 条视频，最多 8 条`, {
      怎么办: '少抠几段视频（matte / bg.front 用在最要紧的那一两镜），其余用透明 PNG 或静态照片；或拆成两个 make_reel_scene 场景',
      抠像: mattes.notes
    })
  }

  /**
   * 贴纸要抠好（用户原话：「为什么素材没有进行抠像」）：sticker 用到的每张图片交给主进程抠 / 裁 ——
   * 白底、纯色底、画出来的棋盘格假透明底去掉，四周留白裁掉（按 w 放的才是物件本身那么大）。
   * 背景是实景、按颜色抠不了的，按照片卡放（白边 + 投影），返回里说清楚，模型可以换一张白底 / 透明底的图。
   * 同一张图还当了底的，底用原图、贴纸另起一个名字用抠好的。
   */
  const bgKeys = new Set<string>()
  const stickerKeys = new Set<string>()
  // 新闻卡的截图不抠（截图就该是一整张），撒下来的素材（钞票、金币照片）和贴纸一样抠
  const docKeys = new Set<string>()
  for (const shot of shots) {
    if (shot.bg.kind === 'asset' && str(shot.bg.asset)) bgKeys.add(str(shot.bg.asset))
    for (const name of v7BgAssets(shot.bg)) bgKeys.add(name)
    for (const it of shot.items) {
      if ((it.kind === 'sticker' || it.kind === 'rain') && str(it.asset)) stickerKeys.add(str(it.asset))
      // 第七版：同一个位置换上来的图和主图一样抠
      for (const name of v7ItemAssets(it).swap) stickerKeys.add(name)
      if (it.kind === 'doc' && str(it.asset)) docKeys.add(str(it.asset))
    }
  }
  for (const key of docKeys) stickerKeys.delete(key)
  const stickerNotes: Raw[] = []
  const aspects: Record<string, number> = { ...matteAspects }
  const printKeys = new Set<string>()
  const renamed = new Map<string, string>()
  /** 要找人脸的图：贴纸名 → 抠好的图（抠不了的用原图）；照片底在排版之后补（满版构图可能拿没用上的图当底） */
  const facePaths = new Map<string, string>()
  const usedAsSticker = new Set<string>()
  for (const shot of shots) for (const it of shot.items) if (it.kind === 'sticker' && str(it.asset)) usedAsSticker.add(str(it.asset))
  // 抠像换上去的图：压脸检查按抠好的那张找脸
  for (const [key, path] of mattes.faces) facePaths.set(key, path)
  for (const key of stickerKeys) {
    const asset = project.assets.find((a) => a.id === assetIds[key])
    if (!asset || asset.kind !== 'image') continue
    const res = await window.desktop
      .cutoutSticker(asset.path)
      .catch((error: unknown): StickerCutoutResult => ({ ok: false, reason: 'error', message: error instanceof Error ? error.message : String(error) }))
    if (res.ok) {
      const useKey = bgKeys.has(key) ? `${key}·贴纸` : key
      if (useKey !== key) renamed.set(key, useKey)
      assetUrls[useKey] = window.desktop.toMediaUrl(res.path)
      aspects[useKey] = Math.round((res.height / Math.max(1, res.width)) * 1000) / 1000
      if (usedAsSticker.has(key)) facePaths.set(useKey, res.path)
      stickerNotes.push({ 名字: key, 素材: asset.name, 处理: res.note })
    } else {
      printKeys.add(key)
      if (usedAsSticker.has(key)) facePaths.set(key, asset.path)
      if (asset.width && asset.height) aspects[key] = Math.round((asset.height / asset.width) * 1000) / 1000
      stickerNotes.push({
        名字: key,
        素材: asset.name,
        处理: `没抠：${res.message}。按照片卡（白边 + 投影）放的；要物件贴纸就换一张白底 / 纯色底 / 透明底的图（检索词加 png / transparent / white background）`
      })
    }
  }
  for (const shot of shots) {
    for (const it of shot.items) {
      if (it.kind !== 'sticker' && it.kind !== 'rain') continue
      const key = str(it.asset)
      const next = renamed.get(key)
      if (next) it.asset = next
      if (renamed.size) renameItemAssets(it, renamed)
      // 写了 key（绿幕 / 黑底 / 白底）的由引擎按颜色抠，不按照片卡放
      if (it.kind === 'sticker' && printKeys.has(key) && it.frame === undefined && it.key === undefined) it.frame = 'print'
    }
  }
  /**
   * 视频素材（第五版）：当贴纸时没有透明通道 —— 按照片卡放（白边 + 投影），像一段贴在桌上在播的画面；
   * 比例按视频的宽高（镜头取景要在视频加载之前就知道它多高）。放进 screen 的不用管（屏幕自己裁）。
   */
  const videoSet = new Set(videoAssets)
  for (const shot of shots) {
    // 抠成透明视频的（matte）、绿幕 / 黑底按 key 抠的不按照片卡放 —— 它们本来就是要露出底的
    for (const it of shot.items) if (it.kind === 'sticker' && videoSet.has(str(it.asset)) && it.frame === undefined && !it.__alpha && it.key === undefined) it.frame = 'print'
  }
  for (const key of videoAssets) {
    const asset = project.assets.find((a) => a.id === assetIds[key])
    if (asset?.width && asset.height && !aspects[key]) aspects[key] = Math.round((asset.height / asset.width) * 1000) / 1000
  }
  // 新闻卡截图的比例：镜头取景要在图加载之前就知道卡片多高
  for (const key of docKeys) {
    const asset = project.assets.find((a) => a.id === assetIds[key])
    if (asset?.width && asset.height) aspects[key] = Math.round((asset.height / asset.width) * 1000) / 1000
  }

  // 画幅跟着工程走（横屏、竖屏都行；摆法按画幅分两套）
  const width = num(args.width) ?? project.width
  const height = num(args.height) ?? project.height
  // 字幕带：场景里的字、物件、标签卡和镜头取景都待在它上面（用户：「字幕遮住了动画的内容」）
  const captions = args.avoidCaptions === false ? null : captionSafeBottom(project)

  /**
   * 排版（reelFrames 的 layoutBoards）：放在抠图之后 —— 贴纸的真实比例这时才知道，抠不了、按照片卡放的那几张（frame:"print"）也标上了。
   * 一镜几组的按构图摆好、量好字、一组一格摆开；字按引擎的真宽量（同一份 reel.js、同一台机器的字体）。
   */
  let engine: ReelEngine
  try {
    engine = reelEngine()
  } catch (error) {
    return fail(`图文片引擎（reel.js）没加载起来，排不了版：${error instanceof Error ? error.message : String(error)}`)
  }
  const wroteGroups = shots.map((s) => Boolean(s.groups?.length))
  // 声明了、哪儿都没用上的图片：满版构图没写底时拿它们当底
  const usedKeys = new Set<string>()
  for (const shot of shots) {
    if (shot.bg.kind === 'asset' && str(shot.bg.asset)) usedKeys.add(str(shot.bg.asset))
    for (const name of v7BgAssets(shot.bg)) usedKeys.add(name)
    for (const it of shot.items) {
      if (str(it.asset)) usedKeys.add(str(it.asset))
      // 抠像换了名字的（原图 / 抠像）和换图、字里透的画面也算用上了，不拿去当别的镜头的底
      if (str(it.__matteFrom)) usedKeys.add(str(it.__matteFrom))
      const refs = v7ItemAssets(it)
      for (const name of [...refs.swap, ...refs.fill]) usedKeys.add(name)
    }
  }
  const sparePhotos = Object.keys(assetIds).filter((key) => !usedKeys.has(key) && project.assets.find((a) => a.id === assetIds[key])?.kind === 'image')
  const board = layoutBoards(shots, seed, {
    engine,
    aspectOf: (name) => aspects[name],
    width,
    height,
    safeTop: 0.05,
    safeBottom: captions?.bottom ?? 0.95,
    look,
    sparePhotos
  })
  const framing: FrameNote[] = board.notes
  /**
   * 第五版：没写的入场 / 过渡按内容轮着配（用户：「素材也只有简单的入场」「过渡方式有非常多」）。
   * 入场按种类 / 构图 / 字型挑；过渡以镜头连续、物件参与的为主，留几刀硬切当节奏。autoTrans:false 只关过渡那一半（没写的就是硬切）。
   */
  const autoEnterCount = autoEnters(shots, seed, look)
  const autoTrans = args.autoTrans === false ? [] : autoTransitions(shots, seed, look)
  for (const shot of shots) for (const it of shot.items) delete it.__screenTimed

  /**
   * 同一逻辑名的视频在同一镜里共用一个播放头。两个位置要不同 in / delay / loop 时不能悄悄画成同一帧：
   * 明确报错，让调用方在 assets 里给同一个 assetId 起两个逻辑名（两个名字 = 两个独立播放头）。
   */
  const playbackVideoSet = new Set(videoAssets)
  for (let i = 0; i < shots.length; i += 1) {
    const shot = shots[i] as Shot
    const uses = new Map<string, Array<{ where: string; offset: number; loop: boolean }>>()
    const addUse = (key: string, where: string, offset: number, loop: boolean): void => {
      if (!playbackVideoSet.has(key)) return
      const list = uses.get(key) ?? []
      list.push({ where, offset: r3(offset), loop })
      uses.set(key, list)
    }
    if (shot.bg.kind === 'asset') addUse(str(shot.bg.asset), '底', -(num(shot.bg.in) ?? 0), shot.bg.loop === true)
    shot.items.forEach((it, k) => {
      if (str(it.asset)) addUse(str(it.asset), `第 ${k + 1} 个元件（${String(it.kind)}）`, (num(it.delay) ?? 0) - (num(it.in) ?? 0), it.loop === true)
    })
    for (const [key, list] of uses) {
      const sig = new Set(list.map((u) => `${u.offset}|${u.loop}`))
      if (sig.size > 1) {
        return fail(`第 ${i + 1} 镜的视频「${key}」同时放在 ${list.map((u) => u.where).join('、')}，但播放起点 / loop 不一样；一个逻辑名只有一个播放头，不能悄悄画成同一帧`, {
          怎么办: `在 assets 里给同一个 assetId 起两个名字（例如 ${key}A / ${key}B），两个位置分别引用；或者把它们的 in、delay、loop 设成一致`,
          用法: list
        })
      }
    }
  }

  /**
   * 深度生长（第五版）：进入镜头是静态照片、trans="grow" 时，自动用本地 Depth Anything V2 算 8 位近度图；
   * 派生 PNG 直接作为 MG 资源交给 reel.js，不伪装成工程素材。模型没装 / 单张失败都不阻断，成片退回原来的矩形网格生长。
   * 同一路径只算一次、顺序跑（depthService 自己也串行，避免同时抢 CPU）。bg.depthGrow:false 或顶层 depthGrow:false 关闭。
   */
  const depthNotes: Raw[] = []
  const depthByPath = new Map<string, { key?: string; message?: string; model?: string; cached?: boolean; ms?: number }>()
  if (args.depthGrow !== false) {
    let noModel = ''
    let serial = 0
    for (let i = 0; i < shots.length; i += 1) {
      const shot = shots[i] as Shot
      if (shot.trans !== 'grow' || shot.bg.kind !== 'asset' || shot.bg.depthGrow === false) continue
      const name = str(shot.bg.asset)
      const asset = project.assets.find((a) => a.id === assetIds[name])
      if (!asset || asset.kind !== 'image') {
        depthNotes.push({ 镜头: i + 1, 素材: name || '未声明', 处理: asset?.kind === 'video' ? '视频底不跑单帧深度，按网格生长' : '不是静态图片，按网格生长' })
        continue
      }
      let got = depthByPath.get(asset.path)
      if (!got) {
        if (noModel) got = { message: noModel }
        else if (typeof window.desktop.depthMap !== 'function') got = { message: '当前版本没有深度图接口' }
        else {
          const res = await window.desktop
            .depthMap({ path: asset.path })
            .catch((error: unknown) => ({ ok: false as const, reason: 'error' as const, message: error instanceof Error ? error.message : String(error) }))
          if (res.ok) {
            let key = ''
            do key = `__reel_depth_${++serial}`
            while (Object.prototype.hasOwnProperty.call(assetUrls, key))
            assetUrls[key] = window.desktop.toMediaUrl(res.path)
            got = { key, model: res.model, cached: res.cached, ms: res.ms }
          } else {
            got = { message: res.message }
            if (res.reason === 'nomodel') noModel = res.message
          }
        }
        depthByPath.set(asset.path, got)
      }
      if (got.key) {
        shot.bg.__depthAsset = got.key
        depthNotes.push({
          镜头: i + 1,
          素材: asset.name,
          处理: `真实深度分层（${got.model || 'Depth Anything V2'}${got.cached ? '，命中缓存' : got.ms ? `，${r2(got.ms / 1000)} 秒` : ''}）`
        })
      } else depthNotes.push({ 镜头: i + 1, 素材: asset.name, 处理: `深度图没算成，按网格生长：${got.message}` })
    }
  }
  // 几组的镜头按组排了时长：总长按排好的算
  const total = shots.reduce((sum, s) => sum + s.d, 0)

  /**
   * 人脸（主进程 YuNet）：贴纸里的脸、照片底里的大脸 —— 排版检查拿它判「字压没压在脸上」。
   * 照片底的比例也记下来（照片铺满画面时脸落在哪要按它算）。检测不了就跳过压脸那一项，返回里说一声。
   */
  for (const shot of shots) {
    if (shot.bg.kind !== 'asset') continue
    const key = str(shot.bg.asset)
    const asset = project.assets.find((a) => a.id === assetIds[key])
    if (!asset || asset.kind !== 'image') continue
    if (aspects[key] === undefined && asset.width && asset.height) aspects[key] = Math.round((asset.height / asset.width) * 1000) / 1000
    if (!facePaths.has(key)) facePaths.set(key, asset.path)
  }
  const assetFaces: Record<string, FaceBox[]> = {}
  const faceErrors: string[] = []
  if (facePaths.size && typeof window.desktop.detectFaces === 'function') {
    const found = await Promise.all(
      [...facePaths].map(async ([key, path]) => {
        const res = await window.desktop.detectFaces(path).catch((error: unknown) => ({ ok: false as const, message: error instanceof Error ? error.message : String(error) }))
        return { key, res }
      })
    )
    for (const { key, res } of found) {
      if (!res.ok) faceErrors.push(`${key}：${res.message}`)
      else if (res.faces.length) assetFaces[key] = res.faces.map((f) => ({ x: r3(f.x), y: r3(f.y), w: r3(f.w), h: r3(f.h), score: r2(f.score) }))
    }
  } else if (facePaths.size) faceErrors.push('这个版本没有人脸检测')

  // 重样提醒在排版之后算（要看每镜最后用的构图和底），顺带和上一个场景比
  const lint = repetitionLint(shots, previousScene(sceneId))

  const duration = num(args.duration) ?? r2(total)
  const koma = num(args.koma)
  if (koma !== undefined && koma !== 0 && (koma < 6 || koma > 60)) return fail(`koma=${koma} 不合适：0 = 每帧都动，或 6–60（参考片是 15，一拍二）`)
  const sfxRaw = args.sfx === false ? 'off' : str(args.sfx) || 'normal'
  const sfxMode = REEL_SFX_MODES.find((m) => m.key === sfxRaw || m.name === sfxRaw)?.key
  if (!sfxMode) return fail(`sfx="${String(args.sfx)}" 不认识：${REEL_SFX_MODES.map((m) => `${m.key} ${m.name}`).join(' / ')}`)
  const sfxGain = num(args.sfxGain)
  if (sfxGain !== undefined && (sfxGain < -30 || sfxGain > 6)) return fail(`sfxGain=${sfxGain} 不合适：-30–6 dB，默认 -8（音效压在人声下面）`)
  let grade: unknown
  if (args.grade === false || args.grade === 'none') grade = false
  else if (typeof args.grade === 'string' && args.grade) {
    const g = resolveReelTreat(args.grade)
    if (!g) return fail(`grade="${args.grade}" 不认识：${REEL_TREATS.map((e) => `${e.key} ${e.name}`).join(' / ')}，或 false 全关`)
    grade = g
  } else if ((args.grade && typeof args.grade === 'object') || args.gradeBg !== undefined || args.gradeSticker !== undefined) {
    const g: Raw = args.grade && typeof args.grade === 'object' ? { ...(args.grade as Raw) } : {}
    if (args.gradeBg !== undefined) g.bg = args.gradeBg
    if (args.gradeSticker !== undefined) g.sticker = args.gradeSticker
    const out: Raw = {}
    for (const role of ['bg', 'sticker']) {
      if (g[role] === undefined) continue
      const v = resolveReelTreat(g[role])
      if (!v) return fail(`grade.${role}="${String(g[role])}" 不认识：${REEL_TREATS.map((e) => e.key).join(' / ')}`)
      out[role] = v
    }
    grade = out
  }
  const reel: Raw = {
    look,
    seed,
    // 工具层自己用的标记（模型写没写底 / 运镜 / 时长）不进场景；构图、组留着（引擎按组取景，之后改场景、跨场景比重样要用）
    shots: shots.map(({ bgGiven: _bg, camGiven: _cam, dGiven: _d, transGiven: _tg, transAuto: _ta, ...rest }) => rest),
    // 哪几个素材名是视频：reel.js 给它们每镜开一个 <video>（data-start = 这一镜的起点，镜头切进来就从头播）
    ...(videoAssets.length ? { videoAssets } : {}),
    // 安全区（画面高的比例）：顶留一点、底到字幕带上沿
    ...(captions ? { safe: { top: 0.05, bottom: captions.bottom } } : {}),
    // 贴纸 / 照片底的真实比例（抠图时量的）：镜头取景在图加载之前就要知道它多高
    ...(Object.keys(aspects).length ? { assetAspect: aspects } : {}),
    // 贴纸 / 照片底里的人脸框（图片坐标 0–1）：引擎挂载时再查一遍排版要用
    ...(Object.keys(assetFaces).length ? { assetFaces } : {}),
    ...(koma !== undefined ? { koma: Math.round(koma) } : {}),
    ...(num(args.grain) !== undefined ? { grain: num(args.grain) } : {}),
    ...(num(args.vignette) !== undefined ? { vignette: num(args.vignette) } : {}),
    ...(num(args.smear) !== undefined ? { smear: num(args.smear) } : {}),
    // 自动音效：档位 + 整体音量；统一调色
    ...(sfxMode !== 'normal' ? { sfx: sfxMode } : {}),
    ...(num(args.sfxGain) !== undefined ? { sfxGain: num(args.sfxGain) } : {}),
    ...(grade !== undefined ? { grade } : {}),
    // 第七版：整屏覆盖层（窗格光影 / 色差 / 网点 / 细条纹）
    ...(args.overlay && typeof args.overlay === 'object' ? { overlay: args.overlay } : {}),
    // 场景在时间线上的起点（say 按它换算的）：render_mg_scene 默认放回这里
    ...(startSec !== undefined ? { timelineStartSec: startSec } : {})
  }

  /**
   * 排版检查（落地前）：同一份引擎把镜头排一遍，模拟每一拍镜头落稳的那一刻、停住的那段、每个元件进完场的那一刻，按真量的外框查。
   * 切字、压脸、字叠字、缩到最小也放不下、组没时间 —— 直接退回，一处都不落地（用户：「切字、压脸直接退回，不只是提醒」）。
   * 字压主体、压进字幕带只提醒。全片都是程序画的底也退回（用户：「不要全部都使用代码编写的底」）。
   */
  let report: LayoutIssue[]
  try {
    report = engine.layoutReport(engine.plan({ ...reel, width, height, duration }))
  } catch (error) {
    return fail(`排版检查没跑起来（引擎出错）：${error instanceof Error ? error.message : String(error)}`)
  }
  const verdict = layoutVerdict(shots, wroteGroups, report, board.issues)
  const bgLint = programBgLint(shots, look)
  if (bgLint.block) {
    verdict.block.push(bgLint.block)
    verdict.fixes.push(bgLint.fix)
  } else if (bgLint.warn) verdict.warn.push(bgLint.warn)
  if (verdict.block.length) {
    return fail(`排版检查没过：${verdict.block.length} 处要改（切字 / 压脸 / 字叠字 / 放不下 / 全是程序底），一处都没落地`, {
      问题: verdict.block.slice(0, 14),
      怎么改: verdict.fixes,
      ...(verdict.warn.length ? { 顺带提醒: verdict.warn.slice(0, 8) } : {}),
      排好的构图: framing.map((note, i) => frameLine(note, i))
    })
  }

  const name = str(args.name) || `图文片·${str((shots[0]?.items.find((it) => it.kind === 'title')?.text as string) || '').slice(0, 10) || '未命名'}`
  const saved = await window.desktop.mgSceneSave({
    id: sceneId || undefined,
    name,
    // 用到地图才带 d3 / topojson / geo.js
    html: reelSceneHtml({ map: usesMap(shots) }),
    duration,
    width,
    height,
    fps: num(args.fps) ?? project.fps,
    transparent: false,
    seed,
    params: { reel, ...(Object.keys(assetUrls).length ? { __assets: assetUrls, __assetIds: assetIds } : {}) },
    notes: `图文片场景（配色 ${look}）：${shots.length} 镜 / ${r2(total)} 秒`
  })
  if (!saved.ok) return fail(saved.message)
  const meta = saved.meta
  rememberScene(meta.id, shots.map((s) => s.frame ?? ''))

  /**
   * 抽帧：每镜一张，最多 8 张；镜头多于 8 个时**均匀挑**，最后一镜一定在里面 ——
   * 以前只取前 6 镜，后面几镜的问题（片尾那镜的免责标签卡、压字幕的贴纸）模型根本看不到。
   * 每镜截哪一刻由引擎挑（autoTimes → reel.js 的 calmAt：镜头停稳、元件进完场、不在甩 / 推穿越里），
   * 运镜中途那一帧带运动模糊、字有重影，模型看了会去改本来没问题的字。
   * 下面这组只是兜底（引擎没给时间点时用）：镜头起点 + 0.9 秒，封顶在镜尾前。
   */
  const times: number[] = []
  let cursor = 0
  for (const shot of shots) {
    times.push(r2(Math.min(cursor + Math.min(0.9, shot.d * 0.6), cursor + shot.d - 0.05)))
    cursor += shot.d
  }
  const uniq = [...new Set(times)]
  const fallback =
    uniq.length <= 8 ? uniq : [...new Set(Array.from({ length: 8 }, (_, k) => uniq[Math.round((k * (uniq.length - 1)) / 7)] as number))]
  // 每镜 3 张（进场 / 运动中 / 停稳），最多 8 镜 24 张：单张小一点（480），拼成每镜一条、4 条一张
  const probe = await window.desktop.mgSceneFrames({ id: meta.id, times: fallback, autoTimes: true, maxSide: 480, format: 'jpeg' })
  if (!probe.ok) return fail(`场景已保存（${meta.id}），但加载失败：${probe.message}`, { sceneId: meta.id })
  const sample = probe.images.length ? probe.images.map((im) => r2(im.t)) : fallback
  const extra = (probe.info.extra ?? null) as Raw | null
  const engineReel = extra && typeof extra.reel === 'object' ? (extra.reel as Raw) : null
  const sets = (Array.isArray(extra?.sampleSets) ? (extra?.sampleSets as SampleSet[]) : []).filter(
    (g) => g && Array.isArray(g.times) && typeof g.shot === 'number' && typeof g.calm === 'number'
  )
  const runtimeErrors = (probe.errors ?? []).slice(0, 6).map((e) => `[${e.kind}] ${e.message}`)
  const raw: AgentImagePart[] = probe.images.map((im) => ({
    mime: im.mime === 'image/png' ? 'image/png' : 'image/jpeg',
    data: im.data
  }))
  const sheet = await contactSheets(raw, sample, sets)
  const images = sheet.images
  const sfxInfo = engineReel?.sfx && typeof engineReel.sfx === 'object' ? (engineReel.sfx as { n?: number; list?: string[] }) : null
  // 渲染进程挂载时按真画布又查了一遍（兜底：落地前查过，这里有问题多半是图的比例 / 字体和估的不一样）
  const mounted = Array.isArray(engineReel?.layout) ? layoutVerdict(shots, wroteGroups, engineReel?.layout as LayoutIssue[], []) : null
  const fits = framing.flatMap((note, i) => note.fits.map((f) => `第 ${i + 1} 镜 ${f}`))
  const faced = Object.keys(assetFaces)

  const out: Raw = {
    ok: true,
    sceneId: meta.id,
    version: meta.version,
    配色: look,
    种子: seed,
    镜头: engineReel?.shots ?? shots.map((s) => ({ d: s.d, bg: s.bg.kind, cam: s.cam.move, trans: s.trans, items: s.items.map((i) => i.kind) })),
    总长: r2(total),
    抽帧时间点: sample,
    ...(sheet.stitched
      ? {
        抽帧怎么看:
          `每镜 3 张横着拼成一条（进场 / 运动中 / 停稳；一镜几组的是每组落稳的那一刻各一张，标着「第几组落稳」），${Math.min(4, sets.length)} 条一张：` +
          '进场 / 运动中那两张带运动模糊是正常的，字清不清楚看标「停稳」「落稳」的那张'
      }
      : {}),
    ...(shots.some((s) => s.recipe) ? { 配方: shots.map((s, i) => (s.recipe ? `第 ${i + 1} 镜 ${s.recipe}` : '')).filter(Boolean) } : {}),
    构图: framing.map((note, i) => frameLine(note, i)),
    ...(framing.some((note) => (note.auto && note.frame !== 'recipe' && note.frame !== 'custom') || note.bgAuto || note.groups?.some((g) => g.auto))
      ? {
        构图说明:
          '标「程序挑」的是你没写 frame、程序按内容挑的（不和上一组 / 上一镜重样）；底标「程序配的真实材质」是你没写 bg、程序按配色档配的真实照片材质。' +
          '觉得不对题就写 frame / bg 指定；写了 x / y 的元件不会被挪'
      }
      : {}),
    排版检查: `过了：每一拍镜头落稳、停住的那段、每个元件进完场的那一刻都按真量的外框查过（切字 / 压脸 / 字叠字 0 处）${faced.length ? `；压脸按 ${faced.length} 张图里找到的人脸查（${faced.slice(0, 6).join('、')}）` : ''}`,
    ...(fits.length ? { 量字: fits.slice(0, 12) } : {}),
    ...(verdict.warn.length ? { 排版提醒: verdict.warn.slice(0, 10) } : {}),
    // 落地前查过、挂载时按真画布又查出来的（图的真实比例 / 字体和估的不一样）：场景已经存了，按这个改了再调一次
    ...(mounted?.block.length ? { 成片里又查出: mounted.block.slice(0, 10), 成片里的怎么改: mounted.fixes } : {}),
    ...(faceErrors.length ? { 人脸检测: `没查成，压脸那一项跳过了：${faceErrors.slice(0, 4).join('；')}` } : {}),
    ...(said.notes.length ? { 跟着旁白: said.notes } : {}),
    ...(startSec !== undefined ? { 落位: `场景放在时间线 ${startSec} 秒（render_mg_scene 默认放回这里）` } : {}),
    ...(sfxInfo
      ? {
        音效:
          sfxMode === 'off'
            ? '关（sfx:"off"）'
            : `按入场 / 出场 / 过渡自动配了 ${sfxInfo.n ?? 0} 个（渲染时合成进视频）：${(sfxInfo.list ?? []).slice(0, 10).join('、')}${(sfxInfo.n ?? 0) > 10 ? ' …' : ''}`
      }
      : {}),
    ...(lint.length ? { 重样提醒: lint } : {}),
    // 第五版：每个切点用的什么过渡（程序挑的标出来）、程序配了几个入场
    过渡: shots
      .map((s, i) => (i === 0 ? '' : `第 ${i + 1} 镜 ${REEL_TRANS.find((x) => x.key === s.trans)?.name ?? s.trans}${s.transAuto ? '·程序挑' : ''}${s.dir ? `（${s.dir}）` : ''}`))
      .filter(Boolean),
    ...(autoTrans.length || autoEnterCount
      ? {
        过渡和入场说明:
          `${autoTrans.length ? `${autoTrans.length} 个切点没写 trans，程序按内容轮着配了（镜头连续 / 物件参与的为主，留几刀硬切）` : ''}` +
          `${autoTrans.length && autoEnterCount ? '；' : ''}${autoEnterCount ? `${autoEnterCount} 个元件没写 enter，按种类 / 构图 / 字型配了入场` : ''}。` +
          '对题的过渡只有你知道（讲到「穿过 / 进入」用 through、两个东西形状像用 match、新闻在电视上播用 screen…），觉得不对就在那一镜写 trans / 元件写 enter；全片要硬切传 autoTrans:false'
      }
      : {}),
    ...(depthNotes.length
      ? {
        深度生长: depthNotes,
        深度生长说明:
          depthNotes.some((n) => String(n.处理 ?? '').startsWith('真实深度分层'))
            ? 'grow 过渡里的照片按真实景物前后分块：近处先从底边升起、建筑 / 人 / 树依次跟上、天空最后；模型没装或单张失败的镜头自动用网格兜底。'
            : '这一条没有可用的真实深度图，grow 照常用网格生长。要真实分层可安装 Depth Anything V2：install_model({ provider:"matting", modelId:"depth-anything-v2-small" })'
      }
      : {}),
    ...(stickerNotes.length ? { 贴纸处理: stickerNotes } : {}),
    ...(mattes.notes.length ? { 抠像: mattes.notes } : {}),
    ...(captions
      ? { 字幕安全区: `元件和镜头取景都待在画面高 ${Math.round(captions.bottom * 100)}% 以上（${captions.from}）；不要字幕的片子传 avoidCaptions:false` }
      : {}),
    ...(engineReel?.notes && Array.isArray(engineReel.notes) && engineReel.notes.length ? { 引擎提醒: engineReel.notes } : {}),
    ...(runtimeErrors.length ? { 运行时报错: runtimeErrors } : {}),
    下一步:
      '看一眼抽帧（每镜一条：进场 / 运动中 / 停稳）和「镜头」里每镜的 focus（第几秒摇 / 推到哪一组、推到几倍）：镜头是不是在旁白讲到那一组时摇过去、' +
      '取景有没有变化（整组装下 / 推近 / 让开）、层级对不对、停稳那张字读不读得出；**再把几条拼图连起来看一遍：相邻两镜是不是同一个摆法**（「构图」里列着每镜每组用的）。' +
      '时机不对就给那一组写 say:"原话" 让程序按转写对齐（要传 startSec），或者改 at / sec。' +
      '有「重样提醒」就换一两组的构图 / 字型 / 底。要改就带 sceneId 再调一次。满意了用 render_mg_scene 渲成片段上时间线（音效会一起合成进去）。'
  }
  if (args.render === true) {
    const res = await deps.render({ sceneId: meta.id, wait: args.wait === true })
    return { content: JSON.stringify({ ...out, 渲染: JSON.parse(res.content) }), images }
  }
  return { content: JSON.stringify(out), images }
}

// ── 入口 ────────────────────────────────────────────────────────────

export async function runReelSceneTool(name: string, args: Raw, deps: ReelSceneToolDeps): Promise<AgentToolResult | null> {
  if (name === 'reel_scene_reference') return reference()
  if (name === 'make_reel_scene') return makeScene(args, deps)
  return null
}
