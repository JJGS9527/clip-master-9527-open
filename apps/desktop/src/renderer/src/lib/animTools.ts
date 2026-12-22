/**
 * 「手绘动画」窗口的 AI 画布工具：AI 像人一样拿笔 —— 输出一笔一笔的笔迹点列（可带压感），
 * 走和鼠标 / 数位板**同一套笔刷**画上去，画完人可以接着擦、挪、改色、补笔。
 *
 * 不提供「画圆 / 画矩形」这类几何代码工具：形状全由笔迹点列构成（过点平滑），
 * 这样 AI 画的东西和人画的东西是同一种数据，能被同样地编辑、复用成部件、逐帧修改。
 *
 * 工具改文档一律走 animStudioStore 的 commit：进同一个撤销栈（用户 Ctrl+Z 能退回 AI 的每一步）。
 * 每次改完让 AI 用 preview_anim 抓图看一眼（带坐标网格），不对就改。
 */
import {
  animCelItems,
  animDocById,
  animDocSummary,
  animFloodFill,
  animFrameAtTick,
  animFrameStarts,
  animTickAtTime,
  animItemBounds,
  animPart,
  animUid,
  animUnionBounds,
  animWithCel,
  ANIM_BRUSHES,
  ANIM_BUILTIN_CHARACTERS,
  compactPts,
  paintAnimFrame,
  registeredAnimDocs,
  transformAnimItem,
  type AnimBrush,
  type AnimCameraKey,
  type AnimCharacter,
  type AnimDoc,
  type AnimInstance,
  type AnimItem,
  type AnimLayer,
  type AnimMatrix,
  type AnimPart,
  type AnimPartVariant,
  type AnimStroke
} from '@kb/preview-engine'
import type { AgentImagePart, AgentToolDef } from '../../../shared/agentChat'
import type { AgentScene } from './agentRun'
import type { AgentToolResult } from './agentTools'
import { animBoxIds } from './animHit'
import { autoBlink, autoLipsync, clearTracks, layoutStoryboard, readScript, setCamera } from './animPerform'
import { useAnimStudio } from '../store/animStudioStore'

function ok(message: string, extra?: Record<string, unknown>): AgentToolResult {
  return { content: JSON.stringify({ ok: true, message, ...extra }) }
}

function fail(message: string, extra?: Record<string, unknown>): AgentToolResult {
  return { content: JSON.stringify({ ok: false, message, ...extra }) }
}

const r1 = (n: number): number => Math.round(n * 10) / 10

function boundsOut(b: [number, number, number, number] | null): number[] | null {
  return b ? b.map((v) => Math.round(v)) : null
}

/** 帧序号：不传 = 当前帧；支持负数（-1 = 最后一帧） */
function frameArg(doc: AnimDoc, raw: unknown, fallback: number): number | string {
  if (raw === undefined || raw === null || raw === '') return fallback
  const n = Math.round(Number(raw))
  if (!Number.isFinite(n)) return `frame 要是数字（第几帧，从 0 数），收到「${String(raw)}」`
  const i = n < 0 ? doc.frames.length + n : n
  if (i < 0 || i >= doc.frames.length) return `没有第 ${n} 帧（共 ${doc.frames.length} 帧，从 0 数）`
  return i
}

/** 图层：名字或 id；不传 = 当前层 */
function layerArg(doc: AnimDoc, raw: unknown, fallback: string): AnimLayer | string {
  const key = typeof raw === 'string' && raw.trim() ? raw.trim() : fallback
  const layer = doc.layers.find((l) => l.id === key) ?? doc.layers.find((l) => l.name === key)
  return layer ?? `没有图层「${key}」，现有：${doc.layers.map((l) => l.name).join('、')}`
}

/** 点列参数：[[x,y],[x,y,p]…] 或扁平 [x,y,x,y…]（没给压感按 1） */
function pointsArg(raw: unknown): number[] | string {
  if (!Array.isArray(raw) || !raw.length) return 'points 要是点的数组，例如 [[100,200],[140,180,0.8],[180,200]]'
  const out: number[] = []
  if (Array.isArray(raw[0])) {
    for (const p of raw) {
      if (!Array.isArray(p) || p.length < 2) return '每个点写成 [x, y] 或 [x, y, 压感0..1]'
      const x = Number(p[0])
      const y = Number(p[1])
      const pr = p.length > 2 ? Number(p[2]) : 1
      if (!Number.isFinite(x) || !Number.isFinite(y)) return `点 ${JSON.stringify(p)} 不是数字`
      out.push(x, y, Number.isFinite(pr) ? Math.min(1, Math.max(0.05, pr)) : 1)
    }
  } else {
    if (raw.length % 2) return '扁平写法 [x,y,x,y…] 的个数要是偶数'
    for (let i = 0; i < raw.length; i += 2) {
      const x = Number(raw[i])
      const y = Number(raw[i + 1])
      if (!Number.isFinite(x) || !Number.isFinite(y)) return `第 ${i / 2} 个点不是数字`
      out.push(x, y, 1)
    }
  }
  if (out.length > 3 * 2000) return '一笔最多 2000 个点：太长的线拆成几笔'
  return out
}

const FRAME_PROP = { type: 'number', description: '第几帧（从 0 数，-1 = 最后一帧）。不传 = 当前帧' }
const LAYER_PROP = { type: 'string', description: '图层名或 id（例如「线稿」「上色」「背景」）。不传 = 当前层' }

export const ANIM_TOOLS: AgentToolDef[] = [
  {
    name: 'get_anim',
    description: '读当前动画的概况：画布尺寸、fps、图层（哪些是所有帧共用的）、每帧停几拍和每层画了几笔、当前帧 / 当前层。动手前先读一次。',
    parameters: { type: 'object', properties: {} }
  },
  {
    name: 'list_anim_items',
    description:
      '列出某帧某层里的每一项（笔迹 / 平涂 / 橡皮）：id、分组 g、颜色、笔宽、点数、包围盒 [x0,y0,x1,y1]、首尾点。' +
      '要挪 / 删 / 改某几笔之前用它找 id（或者按分组 g 操作）。',
    parameters: { type: 'object', properties: { frame: FRAME_PROP, layer: LAYER_PROP } }
  },
  {
    name: 'draw_strokes',
    description:
      '**拿笔画**：一次画若干笔，每笔是一串点（画布像素坐标，左上角是 0,0），笔刷会过点平滑、两头自然收锋，和人用鼠标 / 数位板画的线完全一样。' +
      '\n- points：[[x,y],[x,y,压感]…]。曲线给 6~30 个点就够顺（相邻点距 15~60 像素，相邻两段转向别超过约 45°，一整圈至少 8 个点）；转向超过约 65° 的点保持尖角（矩形的直角、锯齿、头发尖），直线两个点就行。压感 0..1 可省（默认 1），想要「起笔轻、中间重、收笔轻」就写 0.4→1→0.4。' +
      '\n- closed:true 自动回到起点（画圆、画脸的轮廓、窗框）：闭合笔整圈等粗、接缝看不出来。笔宽以内的短笔（size 14~18、两点相距几像素）画出来是圆头胶囊，正好当点点眼。' +
      '\n- 一条逻辑上的线画成一笔（脸的轮廓一笔、眉毛各一笔）；同一个部位的几笔给同一个分组 g（「头」「右手」「嘴」），之后复制帧改动作时按组挪 / 转。' +
      '\n- 默认画在当前帧当前层；线稿画在「线稿」层，上色用 fill_color 填在「上色」层（平涂会自动垫在线稿下面）。' +
      '\n画完**一定** preview_anim 看一眼，形状不对就 transform_items 调、或 erase_items 删掉重画。',
    parameters: {
      type: 'object',
      properties: {
        frame: FRAME_PROP,
        layer: LAYER_PROP,
        color: { type: 'string', description: '这批笔默认颜色（#rrggbb），默认 #111111' },
        size: { type: 'number', description: '这批笔默认笔宽（画布像素）。1920 宽的画布：主线稿 5~7，细节 3~4，粗描边 9~12' },
        brush: { type: 'string', enum: [...ANIM_BRUSHES], description: 'pen 勾线笔（默认，干净线稿）/ marker 马克笔（半透明等宽）/ pencil 铅笔（细、带颗粒）/ brush 毛笔（压感粗细变化大）' },
        group: { type: 'string', description: '这批笔默认的分组名' },
        strokes: {
          type: 'array',
          description: '要画的笔，按顺序画（后画的盖在先画的上面）',
          items: {
            type: 'object',
            properties: {
              points: { type: 'array', items: { type: 'array', items: { type: 'number' } }, description: '[[x,y],[x,y,压感]…]' },
              closed: { type: 'boolean', description: '首尾连起来' },
              color: { type: 'string' },
              size: { type: 'number' },
              brush: { type: 'string', enum: [...ANIM_BRUSHES] },
              opacity: { type: 'number', description: '0..1' },
              group: { type: 'string', description: '分组名' }
            },
            required: ['points']
          }
        }
      },
      required: ['strokes']
    }
  },
  {
    name: 'fill_color',
    description:
      '**填色桶**：在封闭区域里点一下填平涂色（像人用油漆桶一样，按线稿找边界；线上的小缺口按 gap 先堵上）。' +
      '平涂边缘会往线下多长几像素、自动藏在线稿下面。点要落在区域**里面**，别点在线上。' +
      '\n一次可以填好几块：fills:[{x,y,color}]。默认填在当前层；建议线稿在「线稿」层、颜色填在「上色」层（参考所有可见层找边界）。' +
      '\n返回里如果说「碰到画面边缘、占了很大比例」，就是线稿有缺口漏出去了：撤销（undo_anim）→ 补一笔把口子封上 → 再填。',
    parameters: {
      type: 'object',
      properties: {
        frame: FRAME_PROP,
        layer: LAYER_PROP,
        fills: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              x: { type: 'number' },
              y: { type: 'number' },
              color: { type: 'string', description: '#rrggbb' },
              group: { type: 'string' }
            },
            required: ['x', 'y', 'color']
          }
        },
        gap: { type: 'number', description: '堵缺口宽度（画布像素，默认 3，最大 12）' },
        onlyThisLayer: { type: 'boolean', description: 'true = 只按这一层的线找边界（默认参考所有可见层）' }
      },
      required: ['fills']
    }
  },
  {
    name: 'erase_items',
    description:
      '擦除：ids 删指定的几项；group 删整组；box:[x0,y0,x1,y1] 删线条穿过这个框的笔（和轮廓进了框的平涂）；all:true 清空这一格；' +
      'strokes:[{points,size}] 像真橡皮一样局部擦掉一条带。',
    parameters: {
      type: 'object',
      properties: {
        frame: FRAME_PROP,
        layer: LAYER_PROP,
        ids: { type: 'array', items: { type: 'string' } },
        group: { type: 'string' },
        box: { type: 'array', items: { type: 'number' }, description: '[x0,y0,x1,y1]' },
        all: { type: 'boolean' },
        strokes: {
          type: 'array',
          items: { type: 'object', properties: { points: { type: 'array', items: { type: 'array', items: { type: 'number' } } }, size: { type: 'number' } }, required: ['points'] }
        }
      }
    }
  },
  {
    name: 'transform_items',
    description:
      '挪 / 缩放 / 旋转 / 翻转 / 换色某几项（ids 或分组 group；都不给 = 这一格全部）。' +
      '旋转、缩放、翻转绕 pivot 转（不给 = 这些项包围盒的中心；aroundAnchor:true = 绕部件原点）。做动作：复制帧后把「右手臂」组绕肩膀点旋转 25°，就是下一张画。' +
      '也用来修正：画小了 scale:1.3，偏了 dx/dy。部件实例还能 variant 换变体（嘴型、眼睛、手势）。',
    parameters: {
      type: 'object',
      properties: {
        frame: FRAME_PROP,
        layer: LAYER_PROP,
        ids: { type: 'array', items: { type: 'string' } },
        group: { type: 'string' },
        dx: { type: 'number' },
        dy: { type: 'number' },
        scale: { type: 'number', description: '等比缩放倍数' },
        scaleX: { type: 'number' },
        scaleY: { type: 'number' },
        rotate: { type: 'number', description: '顺时针旋转角度（度）' },
        flipX: { type: 'boolean', description: '水平翻转' },
        flipY: { type: 'boolean' },
        pivot: { type: 'array', items: { type: 'number' }, description: '[x,y] 旋转 / 缩放中心' },
        aroundAnchor: { type: 'boolean', description: 'true = 绕第一个部件实例的原点转（肩膀、脖子：抬手、歪头用这个），不用自己算 pivot' },
        variant: { type: 'string', description: '部件实例换成这个变体（嘴型 / 眼睛 / 手势）' },
        color: { type: 'string', description: '换成这个颜色' },
        size: { type: 'number', description: '笔迹改成这个笔宽' },
        regroup: { type: 'string', description: '把这些项改到这个分组' }
      }
    }
  },
  {
    name: 'save_part',
    description:
      '把画好的几笔存成**部件**（头 / 头发 / 眼睛 / 嘴型 / 手势 / 道具…）：之后在任何帧里摆、挪、转、换变体，画一次到处用。' +
      '\n- ids / group 选这一格里要存的内容（都不给 = 这一格全部）。anchor:[x,y] = 部件原点，旋转 / 缩放都绕它：手臂选肩膀、手选手腕、头选脖子、嘴选嘴中心、眼睛选两眼中间。不给 = 包围盒中心' +
      '\n- part 给已有部件的名字或 id = 给它加 / 改一个变体（嘴型 A、E、O…，眼睛 open / closed…）；不给就新建一个（name 起名）。variant = 变体名（默认「默认」）' +
      '\n- 同一个部件的各个变体要按同一个原点画（嘴型都以嘴中心为原点），换变体时才不会跳。存完原地换成一个部件实例（replace:false = 笔迹原样留着）',
    parameters: {
      type: 'object',
      properties: {
        frame: FRAME_PROP,
        layer: LAYER_PROP,
        ids: { type: 'array', items: { type: 'string' } },
        group: { type: 'string' },
        part: { type: 'string', description: '已有部件的名字或 id（加变体用）' },
        name: { type: 'string', description: '新部件的名字（「小圆的嘴」「水杯」）' },
        kind: { type: 'string', description: 'head / hair / eyes / mouth / brows / body / arm / hand / leg / prop' },
        character: { type: 'string', description: '属于哪个角色（同一角色的部件放一起）' },
        variant: { type: 'string', description: '变体名（默认「默认」）' },
        anchor: { type: 'array', items: { type: 'number' }, description: '[x,y] 部件原点（画布坐标）' },
        replace: { type: 'boolean', description: '默认 true：原地换成部件实例' }
      }
    }
  },
  {
    name: 'place_part',
    description: '把一个部件摆进某帧某层：x / y = 部件原点落在哪，rotate 顺时针角度，scale 缩放，flipX 镜像，variant 用哪个变体，group 分组名。',
    parameters: {
      type: 'object',
      properties: {
        frame: FRAME_PROP,
        layer: LAYER_PROP,
        part: { type: 'string', description: '部件名字或 id' },
        variant: { type: 'string' },
        x: { type: 'number' },
        y: { type: 'number' },
        rotate: { type: 'number' },
        scale: { type: 'number' },
        flipX: { type: 'boolean' },
        group: { type: 'string' }
      },
      required: ['part', 'x', 'y']
    }
  },
  {
    name: 'place_character',
    description:
      '把一个角色按默认站姿摆进来（一组部件实例：头、头发、眼睛、嘴、身体、手臂、手…）。x / y = 角色原点（脖子，头和身体接的地方）落在哪；scale 缩放（1 ≈ 头宽 300 像素）；flipX 面朝另一边。' +
      '\n摆完每个部位一个分组「角色名·部位」，之后做动作按组来：transform_items group:"小圆·右臂" rotate:-60 pivot:"anchor"（绕肩膀抬手）、group:"小圆·头" rotate:8 pivot:"anchor"（歪头）；' +
      '换表情 / 嘴型 / 手势用 transform_items 的 variant（先 list_anim_items 看实例 id 和部件名）。',
    parameters: {
      type: 'object',
      properties: {
        frame: FRAME_PROP,
        layer: LAYER_PROP,
        character: { type: 'string', description: '角色名或 id（get_anim 的「角色」里有）' },
        x: { type: 'number' },
        y: { type: 'number' },
        scale: { type: 'number' },
        flipX: { type: 'boolean' }
      },
      required: ['character', 'x', 'y']
    }
  },
  {
    name: 'save_character',
    description:
      '把这一格里摆好的一组部件实例存成**角色**（默认站姿）：之后 place_character 一次摆出整个人。origin:[x,y] = 角色原点（脖子）。' +
      '实例的分组就是部位名（头 / 头发 / 眼睛 / 嘴 / 身体 / 左臂 / 右臂…；同一部位的手和手臂给同一组，抬手时一起转）。',
    parameters: {
      type: 'object',
      properties: {
        frame: FRAME_PROP,
        layer: LAYER_PROP,
        name: { type: 'string', description: '角色名（原创，两三个字）' },
        ids: { type: 'array', items: { type: 'string' }, description: '组成角色的实例（不给 = 这一格所有部件实例）' },
        origin: { type: 'array', items: { type: 'number' }, description: '[x,y] 角色原点（脖子）' },
        note: { type: 'string', description: '一句话介绍（性格、配色），之后画别的帧时参考' }
      },
      required: ['name', 'origin']
    }
  },
  {
    name: 'explode_part',
    description: '把部件实例拆回普通笔迹（要给这一帧单独改形状时用：拆开 → 擦改 / 补笔 → 需要的话 save_part 存成新变体）。',
    parameters: { type: 'object', properties: { frame: FRAME_PROP, layer: LAYER_PROP, ids: { type: 'array', items: { type: 'string' } }, group: { type: 'string' } } }
  },
  {
    name: 'import_parts',
    description:
      '导入现成的部件和角色：from:"builtin" 列出 / 导入内置原创角色（from:"builtin:角色 id"）；from 给另一份已保存的手绘动画 id = 把它的部件和角色拿过来（同一个角色在不同动画里复用）。',
    parameters: { type: 'object', properties: { from: { type: 'string' } }, required: ['from'] }
  },
  {
    name: 'preview_parts',
    description: '把部件的各个变体排成一张图给你看（每格标了名字，红色十字 = 部件原点）：检查嘴型 / 眼睛 / 手势画得像不像、原点对不对。不给 part = 每个部件的默认变体各一格。',
    parameters: { type: 'object', properties: { part: { type: 'string', description: '部件名字或 id' }, size: { type: 'number', description: '每格边长（默认 220）' } } }
  },
  {
    name: 'edit_frames',
    description:
      '帧（一张画）的操作：add 在 index 后加空白帧 / duplicate 复制 index 帧（放在它后面，接着在复制品上改下一张）/ delete / move（index→to）/ select 切到某帧 / hold 设停几拍 / note 改分镜备注。' +
      '\nholds:[2,2,4…] 一次设好前几帧的停拍。动画按 fps 拍算：24fps 下一拍二（hold 2）= 每秒 12 张；口播式的表演大多停 2~6 拍，停得久的「定格」可以 12~48 拍。',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['add', 'duplicate', 'delete', 'move', 'select', 'hold', 'note'] },
        note: { type: 'string', description: 'note 用：分镜备注' },
        index: { type: 'number', description: '对哪一帧（不传 = 当前帧）' },
        to: { type: 'number', description: 'move 的目标位置' },
        hold: { type: 'number', description: '停几拍（add / duplicate / hold 用）' },
        count: { type: 'number', description: 'add / duplicate 一次加几张（默认 1）' },
        holds: { type: 'array', items: { type: 'number' }, description: '从第 0 帧起依次设停拍' }
      }
    }
  },
  {
    name: 'edit_layers',
    description:
      '图层操作：add（name，shared=true 是所有帧共用的层，放背景 / 不动的道具）/ select / rename / delete / show / hide / lock / unlock / opacity / up / down / shared（改成共用）/ perframe（改成逐帧）。' +
      '\n默认有三层：「背景」（共用）、「上色」、「线稿」。画背景先 select「背景」层。',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['add', 'select', 'rename', 'delete', 'show', 'hide', 'lock', 'unlock', 'opacity', 'up', 'down', 'shared', 'perframe'] },
        layer: LAYER_PROP,
        name: { type: 'string' },
        shared: { type: 'boolean' },
        opacity: { type: 'number' }
      },
      required: ['action']
    }
  },
  {
    name: 'set_anim',
    description:
      '改动画设置：name 名字 / fps（默认 24）/ bg 底色（#rrggbb，"" = 透明，叠在视频上用）/ loop 循环 / width+height 画布尺寸（scaleContent:true 时内容跟着缩放）/ ' +
      'boil 活线幅度（线条轻轻抖，像手绘动画每张重描；1~2.5 像素自然，0 = 关）+ boilFps 每秒抖几次（默认 8）。',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        fps: { type: 'number' },
        bg: { type: 'string' },
        loop: { type: 'boolean' },
        boil: { type: 'number' },
        boilFps: { type: 'number' },
        width: { type: 'number' },
        height: { type: 'number' },
        scaleContent: { type: 'boolean' }
      }
    }
  },
  {
    name: 'preview_anim',
    description:
      '**截图自查**：把某几帧画出来给你看（默认当前帧）。默认叠一层坐标网格（边上标的数字是画布像素坐标；看整幅时约每 200 像素一条线，region 放大局部时更密），对位置最有用。' +
      'region:[x,y,w,h] 放大看局部（眼睛、手）；onion:true 把前一帧淡红色垫在下面（检查动作连贯）；最多 6 帧。' +
      '\n每次画完 / 改完都要看：比例对不对、线有没有接上、有没有画出画面、角色在每一帧里是不是同一个人。',
    parameters: {
      type: 'object',
      properties: {
        frames: { type: 'array', items: { type: 'number' }, description: '要看哪几帧（从 0 数）' },
        atSec: { type: 'array', items: { type: 'number' }, description: '改成按动画里的秒数看（对口型、眨眼、镜头都是按时间的：看第 1.2 秒嘴是什么样）' },
        final: { type: 'boolean', description: 'true = 成片效果（套上镜头和活线）' },
        grid: { type: 'boolean', description: '坐标网格（默认 true）' },
        region: { type: 'array', items: { type: 'number' }, description: '[x,y,w,h] 只看这一块（放大）' },
        onion: { type: 'boolean' },
        size: { type: 'number', description: '图的长边像素（默认 768，最大 1024）' }
      }
    }
  },
  {
    name: 'read_script',
    description:
      '读剪辑时间线上的台词：有字幕按字幕一条一句，没有就用口播转写断好的句子；每句带时间线秒数。按字幕分镜、给口播配动画之前先读一次（fromSec / toSec 限定范围，不给 = 全部）。',
    parameters: { type: 'object', properties: { fromSec: { type: 'number' }, toSec: { type: 'number' } } }
  },
  {
    name: 'storyboard',
    description:
      '**按台词分镜铺帧**：shots:[{fromSec, toSec, note}]（时间线秒，按 read_script 的句子时间划；note 写这一镜演什么，例如「小圆摊手：我也不知道」）→ 每一镜一张画，' +
      '停拍 = 到下一镜开始（镜和镜之间不留空）。template = 每张画先复制哪一帧的内容（背景、角色摆好的那张；共用层的背景本来就每帧都有）。' +
      'replace:true 换掉现有所有帧、整份动画对齐到第一镜的时间线位置（之后 auto_lipsync、place_anim 都按它）；不给 = 接在最后面。' +
      '\n一镜 1.5~6 秒、一到三句话；情绪转折、举例、强调处换镜。铺完逐镜做动作：edit_frames select 切过去 → transform_items / variant / draw_strokes 改姿势、补道具 → preview_anim 看。',
    parameters: {
      type: 'object',
      properties: {
        shots: {
          type: 'array',
          items: { type: 'object', properties: { fromSec: { type: 'number' }, toSec: { type: 'number' }, note: { type: 'string' } }, required: ['fromSec', 'toSec'] }
        },
        template: { type: 'number', description: '每镜先复制这一帧的内容' },
        replace: { type: 'boolean', description: 'true = 换掉现有的所有帧（可以撤销）' }
      },
      required: ['shots']
    }
  },
  {
    name: 'auto_lipsync',
    description:
      '**按配音自动对口型**：读剪辑时间线上那段口播的字级时间戳（语音识别）和音量，给角色的嘴部件排口型（表演轨，和帧无关：一张画停两秒，嘴照样一张一合）。' +
      '\n- fromSec / toSec = 时间线秒（不给 = 这个动画在时间线上的位置起、动画时长那么长；还没放上时间线就从剪辑的播放头起）' +
      '\n- 先不给 pinyin 跑一次，返回里有「识别的字」；再按这些字写出拼音（空格分开、一字一个，例如 "jin tian wo men"）带上 pinyin 再跑一次，嘴型按韵母挑，准很多' +
      '\n- 字间短停顿自动闭嘴，长停顿嘴回到画面里实例自己的表情；动画比这段话短时最后一张画自动拉长到说完（extend:false 不拉）' +
      '\n- 对完之后 place_anim 默认放回同一秒，嘴才对得上声音',
    parameters: {
      type: 'object',
      properties: {
        fromSec: { type: 'number', description: '时间线上从第几秒起' },
        toSec: { type: 'number', description: '到第几秒' },
        part: { type: 'string', description: '嘴部件名或 id（默认 kind=mouth 的那个）' },
        pinyin: { type: 'string', description: '和识别的字一一对应的拼音，空格分开（可带声调）' },
        extend: { type: 'boolean' }
      }
    }
  },
  {
    name: 'auto_blink',
    description: '自动眨眼：给眼睛部件写眨眼表演轨（每隔 2~5 秒眨一下，偶尔连眨两下），停帧时角色也是活的。部件要有 closed（闭眼）变体，有 half 的话会先半闭。',
    parameters: {
      type: 'object',
      properties: {
        part: { type: 'string', description: '眼睛部件名或 id（默认 kind=eyes 的那个）' },
        minSec: { type: 'number', description: '最短间隔（默认 2.2）' },
        maxSec: { type: 'number', description: '最长间隔（默认 4.8）' },
        seed: { type: 'number', description: '换个数字就是另一种节奏' }
      }
    }
  },
  {
    name: 'edit_track',
    description:
      '手动写表演轨（给某个部件按时间换变体，和帧无关）：keys:[{atSec 或 tick, v:变体名}]，按时间排好，v 写 "" = 这段交还给画面里实例自己的变体。' +
      '整条替换这个部件同类的轨；clear:"mouth" / "blink" / "all" 清除。适合手动修口型、做「惊讶」时眼睛瞪一下之类。',
    parameters: {
      type: 'object',
      properties: {
        part: { type: 'string' },
        kind: { type: 'string', enum: ['mouth', 'blink', 'custom'] },
        keys: { type: 'array', items: { type: 'object', properties: { atSec: { type: 'number' }, tick: { type: 'number' }, v: { type: 'string' } }, required: ['v'] } },
        clear: { type: 'string', enum: ['mouth', 'blink', 'all'] }
      }
    }
  },
  {
    name: 'set_camera',
    description:
      '**镜头推拉摇移**（只在成片和播放时生效，编辑时看静态画面）：keys:[{atSec, x, y, zoom, rot, ease}] = 第 atSec 秒（动画里的秒）画面中心对准画布上 (x,y)、放大 zoom 倍（1 = 不推）。' +
      '到下一个关键帧之间按 ease 过渡（ease 缓入缓出 / linear 匀速 / hold 停住、到下一个关键帧直接切过去）。整组替换；clear:true 清除。preview_anim final:true 看效果。' +
      '\n常用：说到重点 0.3~0.5 秒推近到脸（zoom 1.3~1.6）；定格时慢慢推 1.0→1.08；切到另一个角色用 hold 直接切。',
    parameters: {
      type: 'object',
      properties: {
        keys: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              atSec: { type: 'number' },
              x: { type: 'number' },
              y: { type: 'number' },
              zoom: { type: 'number' },
              rot: { type: 'number' },
              ease: { type: 'string', enum: ['ease', 'linear', 'hold'] }
            },
            required: ['atSec']
          }
        },
        clear: { type: 'boolean' }
      }
    }
  },
  {
    name: 'undo_anim',
    description: '撤销最近几步（每次画笔 / 填色 / 擦除 / 变换都是一步，和用户按 Ctrl+Z 是同一个撤销栈）。',
    parameters: { type: 'object', properties: { steps: { type: 'number', description: '撤销几步（默认 1，最多 30）' } } }
  },
  {
    name: 'save_anim',
    description: '保存动画（存进当前工程缓存，动效面板「手绘动画」里就能看到；asAsset:true 存成资产，所有工程通用）。asNew:true 另存一份新的。存过之后改动会自动保存。',
    parameters: { type: 'object', properties: { name: { type: 'string' }, asNew: { type: 'boolean' }, asAsset: { type: 'boolean' } } }
  },
  {
    name: 'place_anim',
    description: '把这个动画放到剪辑时间线上（播放头处，或 atSec 秒处；自动找一条空的视频叠加轨）。没保存会先保存。',
    parameters: { type: 'object', properties: { atSec: { type: 'number', description: '放在时间线第几秒（不传 = 播放头）' } } }
  }
]

export const ANIM_PROMPT = `你在「手绘动画」窗口里当动画师：用画布工具**一笔一笔**地画逐帧动画，用户会在你画的基础上接着改。
你不写绘图代码，你拿的是笔：draw_strokes 的每一笔就是一串点（画布像素坐标），笔刷和人用的完全一样。

## 坐标与画布
- 左上角 (0,0)，x 向右、y 向下，单位是画布像素（画布尺寸见 <anim_state>）。preview_anim 默认带坐标网格（边上标着画布坐标），先看网格再定坐标；要精确对位置就用 region 放大那一块看。
- 笔宽也是画布像素：1920 宽的画布上主线稿 5~7、细节 3~4；画布小就按比例减。

## 怎么画得像样（简笔叙事动画 / 讲故事动画的画风）
- 白底、干净的深色线稿（#111111 或很深的棕），角色极简：圆脸、点点眼（短的粗点，size 12~18 的一个极短笔划）、一笔嘴、简化的手（3~4 根手指的连笔）。
- 颜色省着用：头发、衣服、道具平涂一两种颜色（fill_color 填在「上色」层），大部分画面留白。
- 先想清楚构图再下笔：角色占画面多大、头在哪（例如 1920×1080 里中景人物头顶在 y≈180、下巴在 y≈520）。比例按真人简化：头大身小更可爱。
- 曲线多给点（6~30 个，相邻两段转向别超过约 45°），直线两个点就行；转向超过约 65° 的点自动保持尖角。同一部位的几笔给同一个 group（头 / 头发 / 左眼 / 右眼 / 嘴 / 身体 / 左手 / 右手…）。
- 被头发盖住的地方别画脸的轮廓（脸只画露出来的那段弧），不然线会穿过头发、也会把头发切成两块填色。
- 每画完一个部位就 preview_anim 看一眼；不对就 transform_items（挪、缩放、旋转）或 erase_items 删掉重画，别将就。
- 手最难：画大一点（手掌宽度约等于眼睛到嘴的距离），先画手掌一笔，再一根根手指，preview 时用 region 放大看。

## 怎么做成动画
- 动画 = 一串画（帧），每张停几拍（hold）。24fps 下停 2 拍 = 一拍二。讲故事的表演多半是「关键姿势停住 + 口型 / 眨眼小动作」，不需要每拍都画新的。
- 做下一张：edit_frames duplicate 复制当前帧 → 在复制品上只改变化的部分（transform_items 把「右手」组绕肩膀旋转、erase_items 删掉旧嘴型再画新的…）。这样角色每一帧都是同一个人，不会走形。
- 背景放「背景」层（所有帧共用），画一次就够，别每帧重画。
- 做完 preview_anim 看几帧连起来对不对（onion:true 看前一帧的影子）；满意了 save_anim，用户要的话 place_anim 放上时间线。

## 部件和角色（同一个人每帧都一样、做动作不走形）
- 有内置原创角色：import_parts from:"builtin" 看有哪些，导入后 place_character 一次摆出整个人（x/y = 脖子，scale 1 ≈ 头宽 300 像素）。
- 摆好后做动作按「角色名·部位」分组：抬手 transform_items group:"小圆·右臂" rotate:-70 aroundAnchor:true（绕肩膀）；歪头 group:"小圆·头" rotate:8 aroundAnchor:true；
  换嘴型 / 表情 / 手势 = transform_items ids:[实例 id] variant:"O"（list_anim_items 看实例的部件名和变体，preview_parts 看各变体长什么样）。
- 自己设计角色：分部位画（脸、头发、眼睛、嘴、身体、手臂、手）→ 每个部位 save_part 存成部件（anchor：头 = 脖子、手臂 = 肩膀、手 = 手腕、嘴 = 嘴中心、眼睛 = 两眼中间）→
  嘴型、眼睛各画几个变体（同一个原点）→ 各部位摆好、分组设成部位名 → save_character 存成角色。部件互相压叠按先后顺序：先放的在下面（身体 → 手臂 → 头 → 头发 → 眼睛、嘴）。
- 某一帧要个特殊动作 / 表情，部件变体不够用：explode_part 拆开成普通笔迹再改。

## 自动表演（停住的画也是活的）
- 表演轨和帧无关：一张画停 2 秒，嘴照样按配音动、眼睛照样眨。所以关键姿势可以停久一点，不用每拍重画。
- 给口播配动画：auto_lipsync 按时间线那段口播排口型（先跑一次看「识别的字」，再带上拼音跑一次）→ auto_blink → set_anim boil:1.5（活线）→ 说到重点 set_camera 推近。
- 对口型以后 place_anim 默认放回对口型的那一秒；preview_anim atSec:[…] 按秒抽查嘴型，final:true 看带镜头和活线的成片。

## 按字幕给口播铺整段初稿
1. read_script 读台词（用户给了范围就按范围）；import_parts 导入角色（或用已有的）；背景画在「背景」层（所有帧共用）。
2. 在第 0 帧摆好角色当模板（place_character），按台词分镜：一镜 1.5~6 秒，每镜的 note 写清楚演什么（姿势 / 表情 / 道具）→ storyboard replace:true template:0。先把分镜表说给用户听。
3. 逐镜做：edit_frames select 切过去 → 改姿势（transform_items 按「角色名·部位」组转，aroundAnchor）、表情（variant）、补画道具（draw_strokes + fill_color，多处用到的道具 save_part）→ preview_anim 看。
   一镜里要两个关键姿势：duplicate 一张，再用 holds / hold 把这一镜的总长分给两张（总长不变，后面的镜才不会错位）。
4. 都铺完：auto_lipsync（fromSec = 第一镜开始、toSec = 最后一镜结束）→ auto_blink → 重点句 set_camera 推近 → set_anim boil:1.5。
5. preview_anim atSec:[…] final:true 抽查几个时间点 → save_anim → place_anim（自动放回对口型的那一秒）。
- 一次铺不完就分段：先做前 20~30 秒给用户看，满意了再接着往后做。

## 规矩
- 画之前先 get_anim 看画布尺寸和图层；大改之前说一句你的计划（画什么、几帧、每帧停几拍）。
- 每一步都进撤销栈，画坏了 undo_anim。
- 用户手动改过的内容别覆盖：先 list_anim_items / preview_anim 看现状再动。
- 角色要用原创形象，不要照搬别人作品里的角色。`

// ---------------------------------------------------------------------------
// 截图自查：带坐标网格的渲染（AI 定位置靠它）
// ---------------------------------------------------------------------------

const NICE_STEPS = [10, 20, 25, 50, 100, 200, 250, 500, 1000]

function gridStep(span: number): number {
  const want = span / 12
  return NICE_STEPS.find((s) => s >= want) ?? 1000
}

let tintTmp: HTMLCanvasElement | null = null

export function shootAnimFrames(
  doc: AnimDoc,
  frames: number[],
  opts: { grid?: boolean; region?: [number, number, number, number]; onion?: boolean; size?: number; ticks?: number[]; final?: boolean } = {}
): { images: AgentImagePart[]; inked: number[]; size: string } {
  const [rx, ry, rw, rh] = opts.region ?? [0, 0, doc.width, doc.height]
  const longSide = Math.min(1024, Math.max(256, Math.round(opts.size ?? 768)))
  const scale = longSide / Math.max(rw, rh)
  const cw = Math.max(16, Math.round(rw * scale))
  const ch = Math.max(16, Math.round(rh * scale))
  const images: AgentImagePart[] = []
  const inked: number[] = []
  const canvas = document.createElement('canvas')
  canvas.width = cw
  canvas.height = ch
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return { images, inked, size: `${cw}×${ch}` }
  const starts = animFrameStarts(doc)
  for (const [k, index] of frames.entries()) {
    const tick = opts.ticks?.[k] ?? starts[index]
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = doc.bg || '#ffffff'
    ctx.fillRect(0, 0, cw, ch)
    const blank = ctx.getImageData(0, 0, cw, ch).data
    ctx.setTransform(scale, 0, 0, scale, -rx * scale, -ry * scale)
    if (opts.onion && index > 0) {
      tintTmp = tintTmp ?? document.createElement('canvas')
      tintTmp.width = cw
      tintTmp.height = ch
      const g = tintTmp.getContext('2d')
      if (g) {
        g.setTransform(scale, 0, 0, scale, -rx * scale, -ry * scale)
        paintAnimFrame(g, doc, index - 1, { noBg: true })
        g.setTransform(1, 0, 0, 1, 0, 0)
        g.globalCompositeOperation = 'source-in'
        g.fillStyle = '#e5484d'
        g.fillRect(0, 0, cw, ch)
        ctx.save()
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.globalAlpha = 0.3
        ctx.drawImage(tintTmp, 0, 0)
        ctx.restore()
      }
    }
    paintAnimFrame(ctx, doc, index, { noBg: true, tick, camera: opts.final, boil: opts.final })
    const after = ctx.getImageData(0, 0, cw, ch).data
    let changed = 0
    for (let i = 0; i < after.length; i += 16) if (Math.abs(after[i] - blank[i]) + Math.abs(after[i + 1] - blank[i + 1]) + Math.abs(after[i + 2] - blank[i + 2]) > 24) changed += 1
    inked.push(Math.round((changed / (after.length / 16)) * 1000) / 10)
    if (opts.grid !== false) {
      const step = gridStep(Math.max(rw, rh))
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.lineWidth = 1
      ctx.font = '11px sans-serif'
      for (let gx = Math.ceil(rx / step) * step; gx <= rx + rw; gx += step) {
        const sx = Math.round((gx - rx) * scale) + 0.5
        ctx.strokeStyle = gx % (step * 5) === 0 ? 'rgba(0,110,255,0.42)' : 'rgba(0,110,255,0.2)'
        ctx.beginPath()
        ctx.moveTo(sx, 0)
        ctx.lineTo(sx, ch)
        ctx.stroke()
        ctx.fillStyle = 'rgba(0,80,200,0.9)'
        ctx.fillText(String(gx), sx + 2, 11)
      }
      for (let gy = Math.ceil(ry / step) * step; gy <= ry + rh; gy += step) {
        const sy = Math.round((gy - ry) * scale) + 0.5
        ctx.strokeStyle = gy % (step * 5) === 0 ? 'rgba(0,110,255,0.42)' : 'rgba(0,110,255,0.2)'
        ctx.beginPath()
        ctx.moveTo(0, sy)
        ctx.lineTo(cw, sy)
        ctx.stroke()
        ctx.fillStyle = 'rgba(0,80,200,0.9)'
        if (gy > ry) ctx.fillText(String(gy), 2, sy - 2)
      }
      ctx.restore()
    }
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.font = 'bold 12px sans-serif'
    ctx.fillStyle = 'rgba(0,0,0,0.6)'
    const label = opts.ticks ? `${(tick / Math.max(1, doc.fps)).toFixed(2)}s · 第 ${index} 帧` : `第 ${index} 帧`
    ctx.fillText(label, cw - 8 - ctx.measureText(label).width, ch - 8)
    ctx.restore()
    images.push({ mime: 'image/jpeg', data: canvas.toDataURL('image/jpeg', 0.85).split(',')[1] ?? '' })
  }
  return { images, inked, size: `${cw}×${ch}` }
}

/** 部件变体排成一张图（每格标名字，红十字 = 部件原点） */
export function shootParts(doc: AnimDoc, list: Array<{ part: AnimPart; variant: AnimPartVariant }>, cell = 220): AgentImagePart | null {
  const cols = Math.min(4, list.length)
  const rows = Math.ceil(list.length / cols)
  const labelH = 22
  const canvas = document.createElement('canvas')
  canvas.width = cols * cell
  canvas.height = rows * (cell + labelH)
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  list.forEach(({ part, variant }, i) => {
    const cx = (i % cols) * cell
    const cy = Math.floor(i / cols) * (cell + labelH)
    const b = animUnionBounds(doc, variant.items) ?? [-10, -10, 10, 10]
    const x0 = Math.min(b[0], 0)
    const y0 = Math.min(b[1], 0)
    const x1 = Math.max(b[2], 0)
    const y1 = Math.max(b[3], 0)
    const s = Math.min((cell - 24) / Math.max(1, x1 - x0), (cell - 24) / Math.max(1, y1 - y0), 3)
    const ox = cell / 2 / s - (x0 + x1) / 2
    const oy = cell / 2 / s - (y0 + y1) / 2
    const temp: AnimDoc = {
      ...doc,
      width: cell / s,
      height: cell / s,
      bg: '',
      layers: [{ id: 'L', name: 'L', visible: true, locked: false, opacity: 1, shared: true, items: [{ t: 'i', id: 'x', part: part.id, x: ox, y: oy, v: variant.name }] }],
      frames: [{ id: 'F', hold: 1, cels: {} }],
      tracks: [],
      camera: []
    }
    ctx.setTransform(s, 0, 0, s, cx, cy)
    paintAnimFrame(ctx, temp, 0, { noBg: true })
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    const ax = cx + ox * s
    const ay = cy + oy * s
    ctx.strokeStyle = 'rgba(229,72,77,0.9)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(ax - 7, ay)
    ctx.lineTo(ax + 7, ay)
    ctx.moveTo(ax, ay - 7)
    ctx.lineTo(ax, ay + 7)
    ctx.stroke()
    ctx.strokeStyle = '#dddddd'
    ctx.lineWidth = 1
    ctx.strokeRect(cx + 0.5, cy + 0.5, cell - 1, cell + labelH - 1)
    ctx.fillStyle = '#333333'
    ctx.font = '12px sans-serif'
    ctx.fillText(`${part.name} · ${variant.name}`, cx + 6, cy + cell + 15)
  })
  return { mime: 'image/png', data: canvas.toDataURL('image/png').split(',')[1] ?? '' }
}

// ---------------------------------------------------------------------------
// 工具执行
// ---------------------------------------------------------------------------

function pickIds(items: AnimItem[], args: Record<string, unknown>): Set<string> | string {
  const ids = Array.isArray(args.ids) ? args.ids.map(String) : null
  const group = typeof args.group === 'string' && args.group.trim() ? args.group.trim() : null
  if (ids?.length) {
    const have = new Set(items.map((i) => i.id))
    const missing = ids.filter((id) => !have.has(id))
    if (missing.length === ids.length) return `这一格里没有这些 id：${missing.slice(0, 5).join('、')}（先 list_anim_items 查）`
    return new Set(ids.filter((id) => have.has(id)))
  }
  if (group) {
    const hit = items.filter((i) => i.g === group).map((i) => i.id)
    if (!hit.length) {
      const groups = [...new Set(items.map((i) => i.g).filter(Boolean))]
      return `这一格里没有分组「${group}」${groups.length ? `，现有：${groups.join('、')}` : '（这一格的笔都没分组）'}`
    }
    return new Set(hit)
  }
  return new Set(items.map((i) => i.id))
}

function itemBrief(doc: AnimDoc, item: AnimItem): Record<string, unknown> {
  const b = boundsOut(animItemBounds(doc, item))
  if (item.t === 's' || item.t === 'e') {
    const n = item.pts.length / 3
    return {
      id: item.id,
      type: item.t === 's' ? '笔' : '橡皮',
      ...(item.g ? { g: item.g } : {}),
      ...(item.t === 's' ? { color: item.c, ...(item.b ? { brush: item.b } : {}) } : {}),
      size: item.w,
      点数: n,
      包围盒: b,
      首: [r1(item.pts[0]), r1(item.pts[1])],
      尾: [r1(item.pts[(n - 1) * 3]), r1(item.pts[(n - 1) * 3 + 1])]
    }
  }
  if (item.t === 'f') return { id: item.id, type: '平涂', ...(item.g ? { g: item.g } : {}), color: item.c, 轮廓数: item.paths.length, 包围盒: b }
  const part = animPart(doc, item.part)
  return {
    id: item.id,
    type: '部件',
    部件: part?.name ?? `（找不到 ${item.part}）`,
    变体: item.v ?? part?.variants[0]?.name,
    ...(item.g ? { g: item.g } : {}),
    原点: [r1(item.x), r1(item.y)],
    ...(item.r ? { 角度: item.r } : {}),
    ...(item.s !== undefined && item.s !== 1 ? { 缩放: item.s } : {}),
    ...(item.fx ? { 镜像: true } : {}),
    包围盒: b
  }
}

async function runAnimTool(name: string, rawArgs: string): Promise<AgentToolResult> {
  let args: Record<string, unknown> = {}
  try {
    args = rawArgs ? (JSON.parse(rawArgs) as Record<string, unknown>) : {}
  } catch {
    return fail('工具入参不是合法 JSON')
  }
  const st = useAnimStudio.getState()
  const doc = st.doc

  if (name === 'get_anim') {
    const layer = doc.layers.find((l) => l.id === st.layerId)
    return ok('当前动画概况', { ...animDocSummary(doc), 当前帧: st.frame, 当前层: layer?.name ?? st.layerId, 已保存: st.savedId === doc.id, 有未保存改动: st.dirty })
  }

  if (name === 'list_anim_items') {
    const f = frameArg(doc, args.frame, st.frame)
    if (typeof f === 'string') return fail(f)
    const layer = layerArg(doc, args.layer, st.layerId)
    if (typeof layer === 'string') return fail(layer)
    const items = animCelItems(doc, f, layer)
    return ok(`第 ${f} 帧「${layer.name}」${layer.shared ? '（共用层）' : ''}有 ${items.length} 项`, {
      items: items.slice(0, 300).map((item) => itemBrief(doc, item)),
      ...(items.length > 300 ? { 说明: '只列了前 300 项' } : {}),
      总包围盒: boundsOut(animUnionBounds(doc, items))
    })
  }

  if (name === 'draw_strokes') {
    const f = frameArg(doc, args.frame, st.frame)
    if (typeof f === 'string') return fail(f)
    const layer = layerArg(doc, args.layer, st.layerId)
    if (typeof layer === 'string') return fail(layer)
    if (layer.locked) return fail(`图层「${layer.name}」锁定了（edit_layers unlock）`)
    const list = Array.isArray(args.strokes) ? args.strokes : []
    if (!list.length) return fail('strokes 是空的')
    const defColor = typeof args.color === 'string' && args.color.trim() ? args.color.trim() : '#111111'
    const defSize = Number(args.size) > 0 ? Number(args.size) : Math.max(2, Math.round(Math.min(doc.width, doc.height) / 180))
    const defBrush: AnimBrush = ANIM_BRUSHES.includes(args.brush as AnimBrush) ? (args.brush as AnimBrush) : 'pen'
    const defGroup = typeof args.group === 'string' && args.group.trim() ? args.group.trim() : ''
    const made: AnimStroke[] = []
    const problems: string[] = []
    let outside = 0
    list.slice(0, 200).forEach((raw, i) => {
      const s = (raw ?? {}) as Record<string, unknown>
      const pts = pointsArg(s.points)
      if (typeof pts === 'string') {
        problems.push(`第 ${i} 笔：${pts}`)
        return
      }
      if (s.closed === true && pts.length >= 6) pts.push(pts[0], pts[1], pts[2])
      for (let k = 0; k < pts.length; k += 3) if (pts[k] < 0 || pts[k + 1] < 0 || pts[k] > doc.width || pts[k + 1] > doc.height) outside += 1
      const brush: AnimBrush = ANIM_BRUSHES.includes(s.brush as AnimBrush) ? (s.brush as AnimBrush) : defBrush
      const alpha = Number(s.opacity)
      const group = typeof s.group === 'string' && s.group.trim() ? s.group.trim() : defGroup
      made.push({
        t: 's',
        id: animUid('s'),
        pts: compactPts(pts),
        c: typeof s.color === 'string' && s.color.trim() ? s.color.trim() : defColor,
        w: Number(s.size) > 0 ? Math.min(400, Number(s.size)) : defSize,
        ...(brush !== 'pen' ? { b: brush } : {}),
        ...(Number.isFinite(alpha) && alpha > 0 && alpha < 1 ? { a: alpha } : {}),
        ...(group ? { g: group.slice(0, 40) } : {})
      })
    })
    if (!made.length) return fail('一笔都没画上', { 问题: problems })
    const result = useAnimStudio.getState().addItems(made, { frame: f, layerId: layer.id }, 'AI 画笔')
    if (!result.ok) return fail(result.message)
    const after = useAnimStudio.getState().doc
    return ok(`已在第 ${f} 帧「${layer.name}」画了 ${made.length} 笔。用 preview_anim 看一眼。`, {
      ids: made.map((m) => m.id),
      包围盒: boundsOut(animUnionBounds(after, made)),
      ...(problems.length ? { 没画上: problems } : {}),
      ...(outside ? { 提醒: `有 ${outside} 个点在画布外（画布 ${doc.width}×${doc.height}），画外的部分看不到` } : {}),
      ...(!layer.visible ? { 提醒2: '这一层现在是隐藏的，画面上看不到（edit_layers show）' } : {})
    })
  }

  if (name === 'fill_color') {
    const f = frameArg(doc, args.frame, st.frame)
    if (typeof f === 'string') return fail(f)
    const layer = layerArg(doc, args.layer, st.layerId)
    if (typeof layer === 'string') return fail(layer)
    if (layer.locked) return fail(`图层「${layer.name}」锁定了`)
    const fills = Array.isArray(args.fills) ? args.fills.slice(0, 40) : []
    if (!fills.length) return fail('fills 是空的：[{x,y,color}]')
    const gap = Number.isFinite(Number(args.gap)) ? Math.min(12, Math.max(0, Number(args.gap))) : 3
    const results: Array<Record<string, unknown>> = []
    let done = 0
    for (const raw of fills) {
      const item = (raw ?? {}) as Record<string, unknown>
      const x = Number(item.x)
      const y = Number(item.y)
      const color = typeof item.color === 'string' && item.color.trim() ? item.color.trim() : '#cccccc'
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        results.push({ 点: [item.x, item.y], 结果: 'x / y 不是数字' })
        continue
      }
      const now = useAnimStudio.getState().doc
      const result = animFloodFill(now, f, x, y, color, { gap, layerIds: args.onlyThisLayer === true ? [layer.id] : undefined })
      if (!result.ok) {
        results.push({ 点: [Math.round(x), Math.round(y)], 结果: result.message })
        continue
      }
      const fill = typeof item.group === 'string' && item.group.trim() ? { ...result.item, g: item.group.trim().slice(0, 40) } : result.item
      const added = useAnimStudio.getState().addItems([fill], { frame: f, layerId: layer.id }, 'AI 填色')
      if (added.ok) done += 1
      results.push({ 点: [Math.round(x), Math.round(y)], color, id: fill.id, 结果: added.ok ? result.message : added.message })
    }
    return done ? ok(`填了 ${done} 块（第 ${f} 帧「${layer.name}」）。preview_anim 看看有没有漏色 / 溢出。`, { 明细: results }) : fail('一块都没填上', { 明细: results })
  }

  if (name === 'erase_items') {
    const f = frameArg(doc, args.frame, st.frame)
    if (typeof f === 'string') return fail(f)
    const layer = layerArg(doc, args.layer, st.layerId)
    if (typeof layer === 'string') return fail(layer)
    if (layer.locked) return fail(`图层「${layer.name}」锁定了`)
    const items = animCelItems(doc, f, layer)
    if (Array.isArray(args.strokes) && args.strokes.length) {
      const erasers: AnimItem[] = []
      for (const raw of args.strokes.slice(0, 50)) {
        const s = (raw ?? {}) as Record<string, unknown>
        const pts = pointsArg(s.points)
        if (typeof pts === 'string') return fail(`橡皮笔迹：${pts}`)
        erasers.push({ t: 'e', id: animUid('e'), pts: compactPts(pts), w: Number(s.size) > 0 ? Number(s.size) : 24 })
      }
      const r = useAnimStudio.getState().addItems(erasers, { frame: f, layerId: layer.id }, 'AI 擦除')
      return r.ok ? ok(`局部擦了 ${erasers.length} 道`) : fail(r.message)
    }
    let drop: Set<string>
    if (args.all === true) drop = new Set(items.map((i) => i.id))
    else if (Array.isArray(args.box) && args.box.length === 4) {
      const box = args.box.map(Number) as [number, number, number, number]
      if (box.some((v) => !Number.isFinite(v))) return fail('box 要是 [x0,y0,x1,y1] 四个数')
      drop = new Set(animBoxIds(doc, items, box))
    } else {
      if (!(Array.isArray(args.ids) && args.ids.length) && !(typeof args.group === 'string' && args.group.trim())) return fail('给 ids / group / box / all / strokes 其中一种')
      const picked = pickIds(items, args)
      if (typeof picked === 'string') return fail(picked)
      drop = picked
    }
    if (!drop.size) return fail('没有要删的项')
    const n = useAnimStudio.getState().removeItems([...drop], { frame: f, layerId: layer.id })
    return ok(`删了 ${n} 项（第 ${f} 帧「${layer.name}」）`)
  }

  if (name === 'transform_items') {
    const f = frameArg(doc, args.frame, st.frame)
    if (typeof f === 'string') return fail(f)
    const layer = layerArg(doc, args.layer, st.layerId)
    if (typeof layer === 'string') return fail(layer)
    if (layer.locked) return fail(`图层「${layer.name}」锁定了`)
    const items = animCelItems(doc, f, layer)
    const picked = pickIds(items, args)
    if (typeof picked === 'string') return fail(picked)
    if (!picked.size) return fail('这一格是空的')
    const sel = items.filter((i) => picked.has(i.id))
    const b = animUnionBounds(doc, sel)
    const anchorInst = args.aroundAnchor === true ? sel.find((i): i is AnimInstance => i.t === 'i') : undefined
    if (args.aroundAnchor === true && !anchorInst) return fail('aroundAnchor 要选中至少一个部件实例（这些都是普通笔迹，给 pivot:[x,y]）')
    const pivot = anchorInst
      ? [anchorInst.x, anchorInst.y]
      : Array.isArray(args.pivot) && args.pivot.length >= 2
        ? [Number(args.pivot[0]), Number(args.pivot[1])]
        : b
          ? [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]
          : [0, 0]
    const variant = typeof args.variant === 'string' && args.variant.trim() ? args.variant.trim() : null
    if (variant) {
      const insts = sel.filter((i): i is AnimInstance => i.t === 'i')
      if (!insts.length) return fail('variant 只对部件实例有用（选中的都是普通笔迹）')
      const bad = insts.map((i) => animPart(doc, i.part)).filter((p) => p && !p.variants.some((v) => v.name === variant))
      if (bad.length === insts.length) {
        return fail(`没有变体「${variant}」`, { 可用: [...new Set(insts.map((i) => animPart(doc, i.part)))].filter(Boolean).map((p) => `${p?.name}：${p?.variants.map((v) => v.name).join('、')}`) })
      }
    }
    const k = Number(args.scale) > 0 ? Number(args.scale) : 1
    const sx = (Number(args.scaleX) > 0 ? Number(args.scaleX) : k) * (args.flipX === true ? -1 : 1)
    const sy = (Number(args.scaleY) > 0 ? Number(args.scaleY) : k) * (args.flipY === true ? -1 : 1)
    const th = ((Number(args.rotate) || 0) * Math.PI) / 180
    const dx = Number(args.dx) || 0
    const dy = Number(args.dy) || 0
    const a = Math.cos(th) * sx
    const bb = Math.sin(th) * sx
    const c = -Math.sin(th) * sy
    const d = Math.cos(th) * sy
    const m: AnimMatrix = [a, bb, c, d, pivot[0] + dx - (a * pivot[0] + c * pivot[1]), pivot[1] + dy - (bb * pivot[0] + d * pivot[1])]
    const identity = Math.abs(a - 1) < 1e-9 && Math.abs(bb) < 1e-9 && Math.abs(c) < 1e-9 && Math.abs(d - 1) < 1e-9 && !dx && !dy
    const color = typeof args.color === 'string' && args.color.trim() ? args.color.trim() : null
    if (identity && !color && !(Number(args.size) > 0) && typeof args.regroup !== 'string' && !variant) return fail('没有要改的：给 dx/dy、rotate、scale、flipX、color、size、variant 或 regroup')
    const size = Number(args.size) > 0 ? Number(args.size) : null
    const regroup = typeof args.regroup === 'string' ? args.regroup.trim().slice(0, 40) : null
    const r = useAnimStudio.getState().editCel(
      (list) =>
        list.map((item) => {
          if (!picked.has(item.id)) return item
          let next = identity ? item : transformAnimItem(item, m)
          if (color && (next.t === 's' || next.t === 'f')) next = { ...next, c: color }
          if (size && next.t === 's') next = { ...next, w: size }
          if (regroup !== null) next = regroup ? { ...next, g: regroup } : (({ g: _g, ...rest }) => rest as AnimItem)(next)
          if (variant && next.t === 'i') {
            const part = animPart(doc, next.part)
            if (part?.variants.some((v) => v.name === variant)) {
              const { v: _v, ...rest } = next
              next = variant === part.variants[0].name ? rest : { ...rest, v: variant }
            }
          }
          return next
        }),
      { frame: f, layerId: layer.id },
      'AI 变换'
    )
    if (!r.ok) return fail(r.message)
    const after = animUnionBounds(useAnimStudio.getState().doc, animCelItems(useAnimStudio.getState().doc, f, layer).filter((i) => picked.has(i.id)))
    return ok(`已改 ${picked.size} 项`, { 之前包围盒: boundsOut(b), 现在包围盒: boundsOut(after), 中心: pivot.map((v) => Math.round(v)) })
  }

  if (name === 'save_part') {
    const f = frameArg(doc, args.frame, st.frame)
    if (typeof f === 'string') return fail(f)
    const layer = layerArg(doc, args.layer, st.layerId)
    if (typeof layer === 'string') return fail(layer)
    const items = animCelItems(doc, f, layer)
    const picked = pickIds(items, args)
    if (typeof picked === 'string') return fail(picked)
    if (!picked.size) return fail('这一格是空的：先画，再存成部件')
    const b = animUnionBounds(doc, items.filter((i) => picked.has(i.id)))
    const anchor: [number, number] =
      Array.isArray(args.anchor) && args.anchor.length >= 2 && args.anchor.every((v) => Number.isFinite(Number(v)))
        ? [Number(args.anchor[0]), Number(args.anchor[1])]
        : b
          ? [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]
          : [0, 0]
    const r = useAnimStudio.getState().savePart({
      ids: [...picked],
      frame: f,
      layerId: layer.id,
      part: typeof args.part === 'string' ? args.part : undefined,
      name: typeof args.name === 'string' ? args.name : undefined,
      kind: typeof args.kind === 'string' ? args.kind : undefined,
      character: typeof args.character === 'string' ? args.character : undefined,
      variant: typeof args.variant === 'string' ? args.variant : undefined,
      anchor,
      replace: args.replace !== false
    })
    return r.ok ? ok(r.message, { partId: r.partId, 实例: r.instanceId, 原点: anchor.map((v) => Math.round(v)) }) : fail(r.message)
  }

  if (name === 'place_part') {
    const f = frameArg(doc, args.frame, st.frame)
    if (typeof f === 'string') return fail(f)
    const layer = layerArg(doc, args.layer, st.layerId)
    if (typeof layer === 'string') return fail(layer)
    const x = Number(args.x)
    const y = Number(args.y)
    if (!Number.isFinite(x) || !Number.isFinite(y)) return fail('x / y 要是数字（部件原点落在哪）')
    const r = useAnimStudio.getState().placePart({
      part: String(args.part ?? ''),
      variant: typeof args.variant === 'string' && args.variant ? args.variant : undefined,
      x,
      y,
      r: Number(args.rotate) || 0,
      s: Number(args.scale) > 0 ? Number(args.scale) : 1,
      fx: args.flipX === true,
      g: typeof args.group === 'string' ? args.group : undefined,
      frame: f,
      layerId: layer.id
    })
    return r.ok ? ok(r.message, { id: r.id }) : fail(r.message)
  }

  if (name === 'place_character') {
    const f = frameArg(doc, args.frame, st.frame)
    if (typeof f === 'string') return fail(f)
    const layer = layerArg(doc, args.layer, st.layerId)
    if (typeof layer === 'string') return fail(layer)
    const x = Number(args.x)
    const y = Number(args.y)
    if (!Number.isFinite(x) || !Number.isFinite(y)) return fail('x / y 要是数字（角色脖子落在哪）')
    const r = useAnimStudio.getState().placeCharacter({
      character: String(args.character ?? ''),
      x,
      y,
      scale: Number(args.scale) > 0 ? Number(args.scale) : 1,
      flip: args.flipX === true,
      frame: f,
      layerId: layer.id
    })
    if (!r.ok) return fail(r.message)
    const now = useAnimStudio.getState().doc
    const placed = animCelItems(now, f, layer).filter((i) => r.ids?.includes(i.id))
    return ok(`${r.message}。preview_anim 看一眼。`, { 包围盒: boundsOut(animUnionBounds(now, placed)), 部件: placed.map((i) => itemBrief(now, i)) })
  }

  if (name === 'save_character') {
    const f = frameArg(doc, args.frame, st.frame)
    if (typeof f === 'string') return fail(f)
    const layer = layerArg(doc, args.layer, st.layerId)
    if (typeof layer === 'string') return fail(layer)
    const cname = typeof args.name === 'string' ? args.name.trim().slice(0, 20) : ''
    if (!cname) return fail('给角色起个名字（name）')
    if (!Array.isArray(args.origin) || args.origin.length < 2 || !args.origin.every((v) => Number.isFinite(Number(v)))) return fail('origin 要是 [x,y]（角色的脖子）')
    const [ox, oy] = [Number(args.origin[0]), Number(args.origin[1])]
    const want = Array.isArray(args.ids) && args.ids.length ? new Set(args.ids.map(String)) : null
    const items = animCelItems(doc, f, layer)
    const insts = items.filter((i): i is AnimInstance => i.t === 'i' && (!want || want.has(i.id)))
    if (!insts.length) return fail('这一格里没有部件实例：先把各部位 save_part 存成部件、摆好位置')
    const slotOf = (i: AnimInstance): string => (i.g ?? animPart(doc, i.part)?.name ?? '身体').replace(/^.*·/, '').slice(0, 30)
    const rig = insts.map((i) => ({
      part: i.part,
      x: r1(i.x - ox),
      y: r1(i.y - oy),
      g: slotOf(i),
      ...(i.v ? { v: i.v } : {}),
      ...(i.r ? { r: i.r } : {}),
      ...(i.s !== undefined && Math.abs(i.s - 1) > 1e-6 ? { s: i.s } : {}),
      ...(i.fx ? { fx: true } : {})
    }))
    const existing = doc.characters.find((c) => c.name === cname)
    const character = { id: existing?.id ?? `c-${animUid('')}`, name: cname, rig, ...(typeof args.note === 'string' && args.note.trim() ? { note: args.note.trim().slice(0, 300) } : {}) }
    const partIds = new Set(insts.map((i) => i.part))
    const ids = new Set(insts.map((i) => i.id))
    let next: AnimDoc = {
      ...doc,
      characters: existing ? doc.characters.map((c) => (c.id === existing.id ? character : c)) : [...doc.characters, character],
      parts: doc.parts.map((p) => (partIds.has(p.id) && !p.character ? { ...p, character: cname } : p))
    }
    // 这一格里的实例也改成「角色名·部位」分组，和 place_character 摆出来的一样
    next = animWithCel(next, f, layer.id, items.map((i) => (i.t === 'i' && ids.has(i.id) ? { ...i, g: `${cname}·${slotOf(i)}` } : i)))
    useAnimStudio.getState().commit(next, 'AI 存角色')
    return ok(`已存角色「${cname}」：${rig.length} 个部件，部位 ${[...new Set(rig.map((s) => s.g))].join('、')}。之后 place_character 一次摆出来`, { id: character.id })
  }

  if (name === 'explode_part') {
    const f = frameArg(doc, args.frame, st.frame)
    if (typeof f === 'string') return fail(f)
    const layer = layerArg(doc, args.layer, st.layerId)
    if (typeof layer === 'string') return fail(layer)
    const items = animCelItems(doc, f, layer)
    const picked = pickIds(items, args)
    if (typeof picked === 'string') return fail(picked)
    const ids = items.filter((i) => i.t === 'i' && picked.has(i.id)).map((i) => i.id)
    if (!ids.length) return fail('选中的里面没有部件实例')
    const n = useAnimStudio.getState().explodeInstances(ids, { frame: f, layerId: layer.id })
    return ok(`拆开了 ${n} 个部件实例（现在是普通笔迹，list_anim_items 看新 id）`)
  }

  if (name === 'import_parts') {
    const from = typeof args.from === 'string' ? args.from.trim() : ''
    const others = registeredAnimDocs().filter((d) => d.id !== doc.id && (d.parts.length || d.characters.length))
    if (!from || from === 'builtin') {
      return ok('可以导入的角色和部件', {
        内置角色: ANIM_BUILTIN_CHARACTERS.map((c) => ({ from: `builtin:${c.id}`, name: c.name, 说明: c.note, 部件: c.parts.map((p) => `${p.name}（${p.variants.map((v) => v.name).join('/')}）`) })),
        已保存的动画: others.map((d) => ({ from: d.id, name: d.name, 部件数: d.parts.length, 角色: d.characters.map((c) => c.name) }))
      })
    }
    let src: { parts: AnimPart[]; characters: AnimCharacter[] } | null = null
    if (from.startsWith('builtin:')) {
      const key = from.slice('builtin:'.length)
      const pack = ANIM_BUILTIN_CHARACTERS.find((c) => c.id === key || c.name === key)
      if (pack) src = { parts: pack.parts, characters: [pack.character] }
    } else {
      const other = animDocById(from) ?? others.find((d) => d.name === from)
      if (other) src = { parts: other.parts, characters: other.characters }
    }
    if (!src) return fail(`找不到「${from}」：from:"builtin" 先列出能导入的`)
    const r = useAnimStudio.getState().importParts(src, 'AI 导入部件')
    const now = useAnimStudio.getState().doc
    return ok(`导入了 ${r.added} 个部件、${r.characters} 个角色${r.skipped ? `（${r.skipped} 个部件这份动画里已经有了，跳过）` : ''}`, {
      角色: now.characters.map((c) => ({ id: c.id, name: c.name, 部位: [...new Set(c.rig.map((s) => s.g))], ...(c.note ? { 说明: c.note } : {}) })),
      部件: now.parts.map((p) => ({ id: p.id, name: p.name, kind: p.kind, 变体: p.variants.map((v) => v.name) }))
    })
  }

  if (name === 'preview_parts') {
    const key = typeof args.part === 'string' ? args.part.trim() : ''
    const part = key ? doc.parts.find((p) => p.id === key || p.name === key) : undefined
    if (key && !part) return fail(`没有部件「${key}」${doc.parts.length ? `，现有：${doc.parts.map((p) => p.name).join('、')}` : ''}`)
    const list = part ? part.variants.map((variant) => ({ part, variant })) : doc.parts.slice(0, 24).map((p) => ({ part: p, variant: p.variants[0] }))
    if (!list.length) return fail('这份动画里还没有部件（save_part 存，或 import_parts 导入）')
    const img = shootParts(doc, list, Math.min(320, Math.max(120, Number(args.size) || 220)))
    if (!img) return fail('截图失败')
    return {
      content: JSON.stringify({ ok: true, message: part ? `部件「${part.name}」的 ${list.length} 个变体` : `${list.length} 个部件的默认变体`, 格子: list.map((x) => `${x.part.name}·${x.variant.name}`) }),
      images: [img],
      visionPrompt: '逐格核对：形状像不像、各变体是不是同一个风格同样大小、红十字（部件原点）是不是在该转的地方（肩膀、脖子、嘴中心）。'
    }
  }

  if (name === 'edit_frames') {
    const store = useAnimStudio.getState()
    if (Array.isArray(args.holds) && args.holds.length) {
      const holds = args.holds.map(Number).slice(0, doc.frames.length)
      let next = doc
      const frames = next.frames.slice()
      holds.forEach((h, i) => {
        if (Number.isFinite(h) && h >= 1) frames[i] = { ...frames[i], hold: Math.min(600, Math.round(h)) }
      })
      next = { ...next, frames }
      store.commit(next, 'AI 设停帧')
      if (!args.action) return ok(`已设好前 ${holds.length} 帧的停拍`, { 帧: frames.slice(0, 40).map((fr, i) => ({ 序号: i, 停拍: fr.hold })) })
    }
    const action = String(args.action ?? '')
    const cur = useAnimStudio.getState().doc
    const idx = frameArg(cur, args.index, useAnimStudio.getState().frame)
    if (typeof idx === 'string') return fail(idx)
    const hold = Number(args.hold) >= 1 ? Math.round(Number(args.hold)) : undefined
    if (action === 'add' || action === 'duplicate') {
      const count = Math.min(48, Math.max(1, Math.round(Number(args.count) || 1)))
      let at = idx
      for (let i = 0; i < count; i += 1) at = useAnimStudio.getState().insertFrame(at, action === 'add' ? 'blank' : 'duplicate', hold)
      const now = useAnimStudio.getState()
      return ok(`${action === 'add' ? '加了' : '复制出'} ${count} 帧，当前是第 ${now.frame} 帧（共 ${now.doc.frames.length} 帧）`, { 当前帧: now.frame })
    }
    if (action === 'delete') {
      useAnimStudio.getState().deleteFrame(idx)
      return ok(`已删除第 ${idx} 帧，还剩 ${useAnimStudio.getState().doc.frames.length} 帧`)
    }
    if (action === 'move') {
      const to = frameArg(cur, args.to, idx)
      if (typeof to === 'string') return fail(to)
      useAnimStudio.getState().moveFrame(idx, to)
      return ok(`第 ${idx} 帧挪到了第 ${to} 位`)
    }
    if (action === 'select') {
      useAnimStudio.getState().setFrame(idx)
      return ok(`切到第 ${idx} 帧`)
    }
    if (action === 'hold') {
      if (!hold) return fail('hold 要是 ≥1 的整数')
      useAnimStudio.getState().setHold(idx, hold)
      return ok(`第 ${idx} 帧停 ${hold} 拍`)
    }
    if (action === 'note') {
      useAnimStudio.getState().setFrameNote(idx, typeof args.note === 'string' ? args.note : '')
      return ok(`第 ${idx} 帧的分镜备注已更新`)
    }
    return Array.isArray(args.holds) ? ok('已设停拍') : fail('action 要是 add / duplicate / delete / move / select / hold / note')
  }

  if (name === 'edit_layers') {
    const store = useAnimStudio.getState()
    const action = String(args.action ?? '')
    if (action === 'add') {
      const id = store.addLayer(typeof args.name === 'string' ? args.name : undefined, args.shared === true)
      return ok(`加了图层「${useAnimStudio.getState().doc.layers.find((l) => l.id === id)?.name}」并切了过去`, { id })
    }
    const layer = layerArg(doc, args.layer, st.layerId)
    if (typeof layer === 'string') return fail(layer)
    switch (action) {
      case 'select':
        store.setLayer(layer.id)
        return ok(`当前层：「${layer.name}」`)
      case 'rename':
        if (typeof args.name !== 'string' || !args.name.trim()) return fail('rename 要给 name')
        store.patchLayer(layer.id, { name: args.name.trim().slice(0, 40) })
        return ok(`改名为「${args.name.trim()}」`)
      case 'delete': {
        const r = store.deleteLayer(layer.id)
        return r.ok ? ok(r.message) : fail(r.message)
      }
      case 'show':
      case 'hide':
        store.patchLayer(layer.id, { visible: action === 'show' })
        return ok(`「${layer.name}」已${action === 'show' ? '显示' : '隐藏'}`)
      case 'lock':
      case 'unlock':
        store.patchLayer(layer.id, { locked: action === 'lock' })
        return ok(`「${layer.name}」已${action === 'lock' ? '锁定' : '解锁'}`)
      case 'opacity': {
        const v = Number(args.opacity)
        if (!Number.isFinite(v)) return fail('opacity 要是 0..1')
        store.patchLayer(layer.id, { opacity: Math.min(1, Math.max(0, v)) })
        return ok(`「${layer.name}」不透明度 ${Math.min(1, Math.max(0, v))}`)
      }
      case 'up':
      case 'down':
        store.moveLayer(layer.id, action === 'up' ? 1 : -1)
        return ok(`「${layer.name}」已${action === 'up' ? '上移' : '下移'}`)
      case 'shared':
      case 'perframe':
        store.setLayerShared(layer.id, action === 'shared')
        return ok(`「${layer.name}」改成${action === 'shared' ? '共用层（只保留当前帧的内容）' : '逐帧层'}`)
      default:
        return fail('action 不认识')
    }
  }

  if (name === 'set_anim') {
    const store = useAnimStudio.getState()
    const patch: Parameters<typeof store.patchDoc>[0] = {}
    if (typeof args.name === 'string') patch.name = args.name
    if (Number(args.fps) > 0) patch.fps = Number(args.fps)
    if (typeof args.bg === 'string') patch.bg = args.bg.trim()
    if (typeof args.loop === 'boolean') patch.loop = args.loop
    if (Number.isFinite(Number(args.boil)) && args.boil !== undefined) patch.boil = { amp: Math.max(0, Number(args.boil)), fps: Number(args.boilFps) > 0 ? Number(args.boilFps) : doc.boil.fps }
    else if (Number(args.boilFps) > 0) patch.boil = { ...doc.boil, fps: Number(args.boilFps) }
    if (Object.keys(patch).length) store.patchDoc(patch)
    if (Number(args.width) > 0 && Number(args.height) > 0) useAnimStudio.getState().resizeDoc(Number(args.width), Number(args.height), args.scaleContent === true)
    const now = useAnimStudio.getState().doc
    return ok('已更新动画设置', { name: now.name, 画布: `${now.width}×${now.height}`, fps: now.fps, 背景: now.bg || '透明', 循环: now.loop, 活线: now.boil.amp ? now.boil : '关' })
  }

  if (name === 'preview_anim') {
    const frames: number[] = []
    let ticks: number[] | undefined
    if (Array.isArray(args.atSec) && args.atSec.length) {
      ticks = args.atSec.slice(0, 6).map((s) => animTickAtTime(doc, Math.max(0, Number(s) || 0), false))
      for (const t of ticks) frames.push(animFrameAtTick(doc, t))
    } else {
      const asked = Array.isArray(args.frames) && args.frames.length ? args.frames : [st.frame]
      for (const raw of asked.slice(0, 6)) {
        const f = frameArg(doc, raw, st.frame)
        if (typeof f === 'string') return fail(f)
        frames.push(f)
      }
    }
    const region = Array.isArray(args.region) && args.region.length === 4 ? (args.region.map(Number) as [number, number, number, number]) : undefined
    if (region && (region[2] <= 4 || region[3] <= 4)) return fail('region 的宽高太小')
    const shot = shootAnimFrames(doc, frames, { grid: args.grid !== false, region, onion: args.onion === true, size: Number(args.size) || undefined, ticks, final: args.final === true })
    return {
      content: JSON.stringify({
        ok: true,
        message: `抓了${ticks ? `动画第 ${ticks.map((t) => (t / doc.fps).toFixed(2)).join('、')} 秒（第 ${frames.join('、')} 帧）` : `第 ${frames.join('、')} 帧`}（${shot.size}${region ? `，只看 ${region.map((v) => Math.round(v)).join(',')} 这一块` : ''}${args.final === true ? '，成片效果' : ''}；网格每格的数字是画布像素坐标）`,
        画了东西的比例百分比: shot.inked,
        ...(doc.bg ? {} : { 说明: '这份动画是透明底，截图里垫了白色' })
      }),
      images: shot.images,
      visionPrompt: '逐张核对：比例和位置（对着网格读坐标）、线有没有接上、颜色有没有漏出去、角色每帧是不是同一个人、动作是不是想要的。不对就改，对了再往下画。'
    }
  }

  if (name === 'read_script') {
    const from = Number.isFinite(Number(args.fromSec)) && args.fromSec !== undefined ? Number(args.fromSec) : 0
    const to = Number.isFinite(Number(args.toSec)) && args.toSec !== undefined ? Number(args.toSec) : Number.POSITIVE_INFINITY
    const r = readScript(from, to)
    if (!r.lines.length) return fail('时间线上（这个范围里）没有字幕，口播也还没语音识别：先在剪辑里加字幕或做转写，或者直接告诉我要演什么')
    const first = r.lines[0].fromSec
    const last = r.lines[r.lines.length - 1].toSec
    return ok(`时间线 ${first.toFixed(2)}–${last.toFixed(2)} 秒有 ${r.lines.length} 句（来自${r.source}）`, {
      台词: r.lines.slice(0, 200).map((l, i) => ({ i, text: l.text, fromSec: Number(l.fromSec.toFixed(2)), toSec: Number(l.toSec.toFixed(2)) })),
      ...(r.lines.length > 200 ? { 说明: '只列了前 200 句，用 fromSec / toSec 分段读' } : {}),
      总长秒: Number((last - first).toFixed(2))
    })
  }

  if (name === 'storyboard') {
    const shots = (Array.isArray(args.shots) ? args.shots : []).slice(0, 300).map((raw) => {
      const s = (raw ?? {}) as Record<string, unknown>
      return { fromSec: Number(s.fromSec), toSec: Number(s.toSec), note: typeof s.note === 'string' ? s.note : undefined }
    })
    let template: number | undefined
    if (args.template !== undefined) {
      const t = frameArg(doc, args.template, st.frame)
      if (typeof t === 'string') return fail(t)
      template = t
    }
    const r = layoutStoryboard(shots, { template, replace: args.replace === true })
    if (!r.ok) return fail(r.message)
    const now = useAnimStudio.getState().doc
    const starts = animFrameStarts(now)
    return ok(
      `铺了 ${r.count} 镜（第 ${r.first}~${r.first + r.count - 1} 帧，对应时间线 ${r.t0.toFixed(2)}–${r.t1.toFixed(2)} 秒）${args.replace === true ? '，动画已对齐到时间线 ' + r.t0.toFixed(2) + ' 秒' : ''}`,
      {
        分镜: now.frames.slice(r.first, r.first + r.count).map((f, i) => ({
          帧: r.first + i,
          动画里第几秒: Number((starts[r.first + i] / now.fps).toFixed(2)),
          停拍: f.hold,
          ...(f.note ? { 分镜: f.note } : {})
        })),
        下一步: '逐镜 edit_frames select 切过去改动作 / 表情 / 道具（每镜 preview_anim 看一眼），全部铺完再 auto_lipsync（fromSec 用第一镜的时间）→ auto_blink → set_camera'
      }
    )
  }

  if (name === 'auto_lipsync') {
    const pinyin = typeof args.pinyin === 'string' && args.pinyin.trim() ? args.pinyin.trim().split(/[\s,，、]+/).filter(Boolean) : undefined
    const r = await autoLipsync({
      fromSec: Number.isFinite(Number(args.fromSec)) && args.fromSec !== undefined ? Number(args.fromSec) : undefined,
      toSec: Number.isFinite(Number(args.toSec)) && args.toSec !== undefined ? Number(args.toSec) : undefined,
      part: typeof args.part === 'string' && args.part ? args.part : undefined,
      pinyin,
      extend: args.extend !== false
    })
    if (!r.ok) return fail(r.message)
    const heard = String(r.detail?.识别的字 ?? '')
    return ok(r.message, {
      ...r.detail,
      ...(pinyin && pinyin.length !== heard.length ? { 提醒: `拼音 ${pinyin.length} 个、识别的字 ${heard.length} 个，对不齐的部分按音量挑嘴型` } : {}),
      ...(!pinyin ? { 下一步: '按「识别的字」写出拼音（空格分开、一字一个）带上 pinyin 再跑一次，嘴型更准；preview_anim atSec:[…] 抽几个时间点看嘴' } : {})
    })
  }

  if (name === 'auto_blink') {
    const r = autoBlink({
      part: typeof args.part === 'string' && args.part ? args.part : undefined,
      min: Number(args.minSec) > 0 ? Number(args.minSec) : undefined,
      max: Number(args.maxSec) > 0 ? Number(args.maxSec) : undefined,
      seed: Number.isFinite(Number(args.seed)) ? Number(args.seed) : undefined
    })
    return r.ok ? ok(r.message) : fail(r.message)
  }

  if (name === 'edit_track') {
    if (args.clear === 'mouth' || args.clear === 'blink' || args.clear === 'all') {
      const n = clearTracks(args.clear)
      return ok(n ? `清除了 ${n} 条表演轨` : '没有要清除的表演轨')
    }
    const key = typeof args.part === 'string' ? args.part.trim() : ''
    const part = doc.parts.find((p) => p.id === key || p.name === key)
    if (!part) return fail(`没有部件「${key}」${doc.parts.length ? `，现有：${doc.parts.map((p) => p.name).join('、')}` : ''}`)
    const kind = args.kind === 'mouth' || args.kind === 'blink' ? args.kind : 'custom'
    const names = new Set(part.variants.map((v) => v.name))
    const keys: Array<{ tick: number; v: string }> = []
    const bad: string[] = []
    for (const raw of Array.isArray(args.keys) ? args.keys.slice(0, 5000) : []) {
      const k = (raw ?? {}) as Record<string, unknown>
      const v = typeof k.v === 'string' ? k.v : ''
      if (v && !names.has(v)) {
        bad.push(v)
        continue
      }
      const tick = k.atSec !== undefined ? Math.round(Number(k.atSec) * doc.fps) : Math.round(Number(k.tick))
      if (Number.isFinite(tick) && tick >= 0) keys.push({ tick, v })
    }
    if (!keys.length) return fail(bad.length ? `变体不存在：${[...new Set(bad)].join('、')}（有：${[...names].join('、')}）` : 'keys 是空的')
    keys.sort((a, b) => a.tick - b.tick)
    useAnimStudio.getState().patchDoc({ tracks: [...doc.tracks.filter((t) => !(t.part === part.id && t.kind === kind)), { id: animUid('T'), kind, part: part.id, keys }] }, 'AI 写表演轨')
    return ok(`给「${part.name}」写了 ${keys.length} 个关键点（${kind}）`, bad.length ? { 跳过的变体: [...new Set(bad)] } : undefined)
  }

  if (name === 'set_camera') {
    if (args.clear === true) {
      setCamera([])
      return ok('镜头关键帧清掉了')
    }
    const list = Array.isArray(args.keys) ? args.keys.slice(0, 200) : []
    if (!list.length) return fail('keys 是空的（clear:true 清除）')
    const keys: AnimCameraKey[] = []
    for (const raw of list) {
      const k = (raw ?? {}) as Record<string, unknown>
      const sec = Number(k.atSec)
      if (!Number.isFinite(sec) || sec < 0) return fail('每个关键帧要有 atSec（动画里的秒，≥0）')
      const ease = k.ease === 'linear' || k.ease === 'hold' ? k.ease : 'ease'
      keys.push({
        tick: Math.round(sec * doc.fps),
        x: Number.isFinite(Number(k.x)) && k.x !== undefined ? Number(k.x) : doc.width / 2,
        y: Number.isFinite(Number(k.y)) && k.y !== undefined ? Number(k.y) : doc.height / 2,
        zoom: Number(k.zoom) > 0 ? Math.min(20, Math.max(0.1, Number(k.zoom))) : 1,
        ...(Number(k.rot) ? { rot: Number(k.rot) } : {}),
        ease
      })
    }
    setCamera(keys)
    return ok(`设了 ${keys.length} 个镜头关键帧（成片和播放时生效）。preview_anim final:true atSec:[…] 看效果`, {
      关键帧: keys.map((k) => ({ 秒: Number((k.tick / doc.fps).toFixed(2)), x: Math.round(k.x), y: Math.round(k.y), zoom: k.zoom, ease: k.ease }))
    })
  }

  if (name === 'undo_anim') {
    const steps = Math.min(30, Math.max(1, Math.round(Number(args.steps) || 1)))
    let done = 0
    for (let i = 0; i < steps; i += 1) {
      if (!useAnimStudio.getState().past.length) break
      useAnimStudio.getState().undo()
      done += 1
    }
    return done ? ok(`撤销了 ${done} 步`) : fail('没有可撤销的')
  }

  if (name === 'save_anim') {
    const r = await useAnimStudio.getState().save({
      name: typeof args.name === 'string' ? args.name : undefined,
      asNew: args.asNew === true,
      asAsset: args.asAsset === true
    })
    return r.ok ? ok(r.message, { id: r.id }) : fail(r.message)
  }

  if (name === 'place_anim') {
    const r = await useAnimStudio.getState().placeOnTimeline({ atSec: Number.isFinite(Number(args.atSec)) && args.atSec !== undefined ? Number(args.atSec) : undefined })
    return r.ok ? ok(r.message, { clipId: r.clipId }) : fail(r.message)
  }

  return fail(`未知工具：${name}`)
}

/** 手绘动画窗口的 AI 场景（提示词 + 画布工具） */
export function animScene(): AgentScene {
  return {
    name: '手绘动画',
    systemMessages: () => {
      const st = useAnimStudio.getState()
      const layer = st.doc.layers.find((l) => l.id === st.layerId)
      return [
        { role: 'system', content: ANIM_PROMPT },
        {
          role: 'system',
          content: `<anim_state>\n${JSON.stringify({ ...animDocSummary(st.doc, 40), 当前帧: st.frame, 当前层: layer?.name ?? '', 当前画笔: { color: st.color, size: st.size, brush: st.brush } })}\n</anim_state>`
        }
      ]
    },
    tools: ANIM_TOOLS,
    runTool: async (name, rawArgs) => {
      try {
        return await runAnimTool(name, rawArgs)
      } catch (error) {
        return fail(`工具 ${name} 失败：${error instanceof Error ? error.message : String(error)}`)
      }
    },
    visionPrompt: '逐张核对画面：比例、位置、线有没有接上、颜色有没有漏出去、每帧角色是不是同一个人。不对就改，对了告诉用户你看到了什么、接下来画什么。',
    usePlan: false,
    // 按字幕铺一整段初稿要几十上百次画笔 / 变换 / 截图（还在推进时循环会自动再延长，硬上限见 agentRun）
    maxRounds: 100
  }
}
