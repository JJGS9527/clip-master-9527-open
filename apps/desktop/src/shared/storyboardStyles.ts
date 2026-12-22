/**
 * 故事板的画风预设。
 *
 * 为什么要成体系而不是让用户自己写一行风格词：**不同画风要改的不只是正向词**。
 * 以简笔画为例，光靠在正向里加 "stick figure" 是出不来的 ——
 *
 * 1. 风格词必须排在提示词**最前面**。放尾巴会被前面一长串「昏暗公寓 / 窗外暴雨 /
 *    羊毛毯质感」压掉，模型先画出一个写实场景，再在上面勉强抽象一下。
 * 2. 负向词得反着写。写实风的负向是「别模糊、别多手指」，线稿风的负向是
 *    「别上阴影、别渐变、别上色」—— 写实风眼里的优点正是线稿风的杂质。
 * 3. 时间/光线字段要丢掉。"late night, dim rim light" 和「白底粗线条」直接冲突。
 * 4. 反漂移负向词（`wrong gray blanket color`）在单色画风里毫无意义，
 *    只会稀释其它负向词的权重。
 * 5. 定妆图的措辞要跟着换。原来写死的 "even soft lighting, full detail"
 *    在简笔画里是**反向指令** —— 全片角色一致性的锚点自己先跑偏了。
 * 6. 连拆解用的 LLM 都要换口径。简笔画一镜只放得下一个动作 + 一两件道具，
 *    外观锚点也只认一两个可辨识特征，让模型照写实风去写「布料质感 + 光影」
 *    等于白写。
 *
 * 也就是说画风是一组**互相咬合的约束**，散落在六个地方。把它们收在一张表里，
 * 用户点一下就整套切换，而不是自己去六个字段里逐个对齐。
 *
 * 表的形状参考 ai-comic-factory 的 presets.ts（label / llmPrompt / imagePrompt /
 * negativePrompt 四件套），按本项目的需要补了上面 3~6 条。
 * 简笔画一类的提示词用词取自公开的 stickman / whiteboard explainer 提示词实践。
 */

/** 预设 id。`custom` 不是一种画风，是「用户自己写的，别来覆盖我」的标记 */
export const STYLE_PRESET_IDS = [
  'stickman',
  'doodle',
  'whiteboard',
  'sketch',
  'manga',
  'anime',
  'cinematic',
  'flat',
  'inkwash',
  'crayon',
  'custom'
] as const
export type StylePresetId = (typeof STYLE_PRESET_IDS)[number]

/** 缩略图画法。内联 SVG 画出来，不引素材文件 —— 十来张预览图不值得进打包 */
export type SwatchKind =
  | 'stick'
  | 'doodle'
  | 'whiteboard'
  | 'pencil'
  | 'manga'
  | 'anime'
  | 'photo'
  | 'flat'
  | 'ink'
  | 'crayon'
  | 'custom'

export type StylePreset = {
  id: StylePresetId
  /** 下拉 / 卡片上的中文名 */
  label: string
  /** 一句话：这个画风适合什么内容。选之前要能判断，而不是选完看图猜 */
  note: string
  /** 出图正向风格词（英文。CLIP / T5 对中文基本无效） */
  stylePrompt: string
  /** 出图负向词（英文） */
  negative: string
  /**
   * 给拆解 LLM 的画面取向，会和用户自己填的那行**并列**送过去（不覆盖）。
   * 用中文写：这段是喂给对话模型的，不是喂给出图模型的。
   */
  llmHint: string
  /**
   * 外观锚点的书写口径，同时是拆解 LLM 的约束和界面上的说明。
   * 中文，理由同 llmHint。
   */
  appearanceRule: string
  /**
   * 外观锚点的英文范例，当角色卡输入框的占位提示。
   *
   * 和 appearanceRule 分开是因为占位符要的是**能照着改的一行字**，不是一条规则。
   * 原来这里写死的是写实风的例子（羊毛衫 + 圆框眼镜），
   * 简笔画用户照着填就会得到一堆画不出来的细节。
   */
  appearanceExample: string
  /**
   * 环境锚点的英文范例，当场景卡输入框的占位提示。
   * 原来写死的例子带着 "dim" 和 "heavy rain"（都是光线/氛围），
   * 在不吃光线的画风里是在教用户写废字。
   */
  settingExample: string
  /**
   * 风格词排在提示词最前面还是最后面。
   *
   * 强风格化的画风必须排最前：画风是这里最强的约束，排在一长串写实细节后面会被压掉。
   * 写实风放最后（保持原行为）—— 它的风格词本来就和场景描述同向，不争。
   */
  styleFirst: boolean
  /**
   * 这个画风有没有「颜色」这回事。
   * false → 不生成 `wrong X color` 反漂移负向词（单色画风里它没有意义，
   * 而且会挤掉真正管用的 `shading` / `gradients`）。
   */
  colorAnchors: boolean
  /**
   * 认不认「时间 / 光线」。
   * false → 分镜的 timeOfDay 不进提示词。白底线稿谈不上什么黄金时刻，
   * 硬塞进去只会把模型推回写实渲染。拼出来的提示词界面上是可见的，不是暗改。
   */
  lighting: boolean
  /** 角色定妆图的取景措辞，替代原来写死的那句写实布光 */
  sheetLook: string
  /** 场景定调图的取景措辞 */
  plateLook: string
  /** 缩略图画法 */
  swatch: SwatchKind
}

/**
 * 线稿 / 单色画风共用的负向词底子。
 *
 * 这一串是这类画风的**关键**：正向说「白底粗线条」，但模型的先验里
 * 「画一个人」默认就带阴影和体积。不把 shading / gradients / 3d render
 * 明确压掉，出来的是一个打了柔光的卡通人，不是简笔画。
 */
const LINE_ART_NEGATIVE =
  'shading, shadows, gradients, color, colored, painting, photo, photorealistic, 3d render, ' +
  'cel shading, texture, grain, detailed background, realistic anatomy, muscle definition, ' +
  'lowres, blurry, watermark, signature, text, letters'

/** 有细节的画风共用的负向词底子 */
const DETAILED_NEGATIVE = 'lowres, blurry, watermark, signature, extra fingers, extra limbs, deformed hands, bad anatomy'

/**
 * 预设表。
 *
 * 顺序就是界面上的顺序：先排三种「越简越好」的手绘（这类最需要成套约束，
 * 也是短视频口播最常用的），再排草图与漫画，写实排在中间偏后，
 * 最后是几种美术风。`custom` 单独放在末尾。
 */
export const STYLE_PRESETS: Record<StylePresetId, StylePreset> = {
  stickman: {
    id: 'stickman',
    label: '火柴人简笔画',
    note: '白底粗线条，一镜一个动作。口播吐槽、讲段子、道理类内容最省事的画风',
    stylePrompt:
      'minimalist stick figure line drawing, thick black marker outlines on plain white background, ' +
      'uniform line weight, flat 2d doodle, no shading, no color fill, high contrast black and white, ' +
      'lots of empty space',
    negative: LINE_ART_NEGATIVE,
    llmHint:
      '极简火柴人简笔画。每一镜只保留一个看得见的主体动作，道具最多一两件；' +
      '不要写光影、材质、色彩，也不要安排复杂背景。',
    appearanceRule: '简笔画只认一两个可辨识特征（发型轮廓、一件标志性配饰）。不要写布料质感、光影、配色。',
    appearanceExample: 'ponytail, round glasses',
    settingExample: 'bare room, one desk and one chair, plain white',
    styleFirst: true,
    colorAnchors: false,
    lighting: false,
    sheetLook: 'full body stick figure, front view, standing straight, arms visible, plain white background, black outline only',
    plateLook: 'a few simple line-drawn props only, plain white background, no people, no shading',
    swatch: 'stick'
  },
  doodle: {
    id: 'doodle',
    label: '手绘涂鸦',
    note: '圆头大眼、线条带点抖，比火柴人多一点表情。适合软萌、自嘲、生活流叙事',
    stylePrompt:
      'cute hand-drawn doodle illustration, round head character with big dot eyes, ' +
      'wobbly thin black ink lines, plain white paper background, flat 2d, no shading, ' +
      'sparse minimal props, notebook sketch charm',
    negative: LINE_ART_NEGATIVE,
    llmHint:
      '手绘涂鸦风，圆头简化造型。每一镜一个清晰动作或表情，场景元素极少；表情可以夸张，但不要写光影材质。',
    appearanceRule: '只写能用几笔画出来的特征：发型轮廓、一件配饰、体型胖瘦。不要写布料、光影、具体色号。',
    appearanceExample: 'round head, short bob hair, tiny backpack',
    settingExample: 'small room, a bed and a window, few props',
    styleFirst: true,
    colorAnchors: false,
    lighting: false,
    sheetLook: 'full body doodle character, front view, simple round head, plain white background, thin ink outline only',
    plateLook: 'a few doodled props only, plain white paper background, no people',
    swatch: 'doodle'
  },
  whiteboard: {
    id: 'whiteboard',
    label: '白板讲解',
    note: '马克笔画在白板上，带箭头和图标。知识科普、流程讲解、带数据的口播',
    stylePrompt:
      'whiteboard explainer illustration, black dry-erase marker line art on clean white board, ' +
      'simple icons and arrows, flat 2d diagram look, no shading, generous empty space',
    negative: `${LINE_ART_NEGATIVE}, paper texture, canvas texture`,
    llmHint:
      '白板讲解风。每一镜当一页讲解图来写：一个主体 + 必要的箭头或图标示意；优先写得清楚，而不是写得好看。',
    appearanceRule: '只写一两个可辨识特征。讲解风里人物是示意符号，不需要外观细节。',
    appearanceExample: 'short spiky hair, necktie',
    settingExample: 'simple office diagram, desk icon and door icon',
    styleFirst: true,
    colorAnchors: false,
    lighting: false,
    sheetLook: 'full body marker drawing of the character, front view, clean white board background, outline only',
    plateLook: 'simple marker-drawn diagram of the place, clean white board background, no people',
    swatch: 'whiteboard'
  },
  sketch: {
    id: 'sketch',
    label: '铅笔分镜草图',
    note: '传统影视分镜本的样子：铅笔线 + 轻排线。用来先把镜头顺一遍，再决定要不要精修',
    stylePrompt:
      'rough pencil storyboard sketch, graphite lines on off-white paper, loose gestural strokes, ' +
      'light hatching for shadow, monochrome, film pre-production board panel',
    negative: 'color, colored, vibrant, photo, photorealistic, 3d render, clean vector lines, watermark, signature, lowres, blurry',
    llmHint: '影视分镜草图。按镜头语言来写：交代环境的镜头要有，景别要有变化，动作写清楚指向。',
    appearanceRule: '写发型、体型、常穿衣服的轮廓即可，草图阶段不必写材质与配色。',
    appearanceExample: 'tall, messy short hair, long coat',
    settingExample: 'city apartment living room, window, sofa',
    styleFirst: true,
    colorAnchors: false,
    lighting: true,
    sheetLook: 'character study sketch, front view, upper body, pencil on off-white paper, plain background',
    plateLook: 'empty location sketch, no people, pencil on off-white paper',
    swatch: 'pencil'
  },
  manga: {
    id: 'manga',
    label: '日式漫画（黑白）',
    note: '网点纸 + 干净线稿。情绪转折多、有对白的故事类内容',
    stylePrompt:
      'japanese manga panel, grayscale ink drawing, clean confident linework, screentone shading, ' +
      'expressive eyes, detailed drawing',
    negative: `color, colored, western comic, american comic, franco-belgian comic, photo, painting, 3d render, ${DETAILED_NEGATIVE}`,
    llmHint: '日式漫画分镜。可以用夸张表情和特写推进情绪；对白单独放进 dialogue，不要写进画面描述。',
    appearanceRule: '写发型发色、体型、常穿衣服、显著配饰。黑白稿里「深色 / 浅色」比具体色号有用。',
    appearanceExample: 'long dark hair, school uniform, thin frame',
    settingExample: 'school classroom, rows of desks, window wall',
    styleFirst: true,
    colorAnchors: false,
    lighting: true,
    sheetLook: 'manga character reference sheet, front view, upper body, neutral expression, plain light background',
    plateLook: 'establishing manga panel, empty scene, no people',
    swatch: 'manga'
  },
  anime: {
    id: 'anime',
    label: '日系动画（彩色）',
    note: '赛璐璐上色、干净线稿、背景完整。要成片质感的故事片',
    stylePrompt:
      'anime key visual, clean cel shading, vibrant flat colors, crisp lineart, detailed background, ' +
      'studio animation quality',
    negative: `grayscale, monochrome, sketch, photo, photorealistic, 3d render, western comic, ${DETAILED_NEGATIVE}`,
    llmHint: '日系动画分镜。画面可以有完整背景与光线氛围；情绪靠表情和构图，不要写心理活动。',
    appearanceRule: '写发型发色、瞳色、体型、常穿衣服与配饰，带上具体颜色 —— 彩色画风里配色就是识别特征。',
    appearanceExample: 'short silver hair, amber eyes, navy blazer, red ribbon',
    settingExample: 'city apartment living room, warm lamp light, rain on the window',
    styleFirst: true,
    colorAnchors: true,
    lighting: true,
    sheetLook: 'anime character reference sheet, front view, upper body, neutral expression, even lighting, plain light gray background',
    plateLook: 'anime background art, empty scene, no people',
    swatch: 'anime'
  },
  cinematic: {
    id: 'cinematic',
    label: '电影感写实',
    note: '35mm 胶片质感、青橙调。真人短片、访谈类的配图分镜',
    stylePrompt: 'cinematic still, 35mm film, teal-orange grade, soft rim light, high detail',
    negative: `lowres, blurry, watermark, text, extra fingers, deformed`,
    llmHint: '电影感写实。可以写光线与氛围，镜头语言按真人拍摄来安排。',
    appearanceRule: '写发型发色、体型、服装材质与配色、显著配饰 —— 写实画风里这些细节就是一致性的来源。',
    appearanceExample: 'short black hair, gray wool sweater, round glasses',
    settingExample: 'dim city apartment living room, heavy rain outside window',
    // 写实风保持原行为：风格词放最后。它和场景描述同向，不需要抢位置
    styleFirst: false,
    colorAnchors: true,
    lighting: true,
    sheetLook: 'neutral expression, even soft lighting, plain light gray background, full detail',
    // 不写 "natural lighting"：定调图的光线该由 setting 自己说（"dim" / "golden hour"），
    // 这里硬加一句会和夜景、雨天的场景描述打架 —— 也是保持升级前的原样
    plateLook: 'empty scene, no people',
    swatch: 'photo'
  },
  flat: {
    id: 'flat',
    label: '扁平插画',
    note: '大色块、几何造型、有限配色。商业口播、产品讲解、观点类',
    stylePrompt:
      'flat vector illustration, bold simple shapes, limited harmonious palette, clean geometric composition, ' +
      'no outline shading, modern editorial illustration',
    negative: 'photo, photorealistic, 3d render, gradient mesh, texture, grain, sketch lines, watermark, lowres, blurry',
    llmHint: '扁平插画风。每一镜一个清晰概念，构图简洁；不要堆细节，靠造型和色块表达。',
    appearanceRule: '写造型特征 + 一两个主色（例如 "short hair, mustard yellow jacket"）。不要写材质与光影。',
    appearanceExample: 'short hair, mustard yellow jacket',
    settingExample: 'office interior, desk, plant, large window',
    styleFirst: true,
    colorAnchors: true,
    lighting: false,
    sheetLook: 'flat vector character, front view, full body, plain light background, no shading',
    plateLook: 'flat vector scene illustration, empty, no people',
    swatch: 'flat'
  },
  inkwash: {
    id: 'inkwash',
    label: '水墨',
    note: '留白多、墨色晕开。国风叙事、诗词、历史类内容',
    stylePrompt:
      'chinese ink wash painting, sumi-e brush strokes, soft bleeding ink on rice paper, ' +
      'large empty space, muted monochrome with a single accent tone',
    negative: 'photo, 3d render, vibrant saturated colors, hard vector lines, digital art, watermark, lowres, blurry',
    llmHint: '水墨风。构图要留白，一镜一个意象；写看得见的景与人的姿态，不写解释性的话。',
    appearanceRule: '写姿态与服饰形制的轮廓（例如 "long robe, hair in a topknot"）。水墨不认具体色号。',
    appearanceExample: 'long robe, hair in a topknot',
    settingExample: 'misty mountain river, a single boat',
    styleFirst: true,
    colorAnchors: false,
    lighting: false,
    sheetLook: 'ink wash character study, front view, full body, rice paper background, minimal strokes',
    plateLook: 'ink wash landscape, empty scene, no people, large empty space',
    swatch: 'ink'
  },
  crayon: {
    id: 'crayon',
    label: '蜡笔童书',
    note: '蜡质笔触、暖色、造型憨。亲子、童年回忆、温情类',
    stylePrompt:
      'children book crayon illustration, waxy textured strokes, warm naive colors, ' +
      'simple friendly shapes, hand-made picture book look',
    negative: 'photo, photorealistic, 3d render, sharp vector lines, dark grim tones, horror, watermark, lowres, blurry',
    llmHint: '蜡笔童书风。画面温和、动作简单清楚；不要写惊悚或复杂的场面。',
    appearanceRule: '写造型 + 一两个暖色（例如 "round face, red scarf"）。不要写材质细节。',
    appearanceExample: 'round face, red scarf',
    settingExample: 'cozy bedroom, bunk bed, toy box',
    styleFirst: true,
    colorAnchors: true,
    lighting: false,
    sheetLook: 'crayon drawing of the character, front view, full body, plain paper background',
    plateLook: 'crayon drawing of the place, empty scene, no people',
    swatch: 'crayon'
  },
  custom: {
    id: 'custom',
    label: '自定义',
    note: '风格词与负向词完全由你写。改过上面任一栏就会自动落到这里',
    // custom 不带内容：应用它的时候**不能**动用户已经写好的那两段文本
    stylePrompt: '',
    negative: '',
    llmHint: '',
    appearanceRule: '写不会变的外观：发型、发色、体型、常穿的衣服、显著配饰。',
    appearanceExample: 'short black hair, gray wool sweater, round glasses',
    settingExample: 'dim city apartment living room, heavy rain outside window',
    styleFirst: false,
    colorAnchors: true,
    lighting: true,
    sheetLook: 'neutral expression, even soft lighting, plain light gray background, full detail',
    plateLook: 'empty scene, no people',
    swatch: 'custom'
  }
}

/** 界面上的排列顺序 */
export const STYLE_PRESET_LIST: StylePreset[] = STYLE_PRESET_IDS.map((id) => STYLE_PRESETS[id])

/** 默认画风。保持老工程的行为：没选过就是电影感写实 */
export const DEFAULT_STYLE_PRESET: StylePresetId = 'cinematic'

export function getStylePreset(id: string | undefined): StylePreset {
  return STYLE_PRESETS[(id ?? '') as StylePresetId] ?? STYLE_PRESETS[DEFAULT_STYLE_PRESET]
}

/** 这个画风是不是「单色线稿」一类。界面上要据此提醒哪些字段会被忽略 */
export function isLineArtPreset(preset: StylePreset): boolean {
  return !preset.colorAnchors && !preset.lighting
}

/** 外部来源（Agent 工具参数）给的字符串是不是一个真实的画风 id */
export function isStylePresetId(value: string): value is StylePresetId {
  return (STYLE_PRESET_IDS as readonly string[]).includes(value)
}

/**
 * 从已经存下来的风格词反推是哪个预设。
 *
 * 只给**老数据迁移**用：以前没有 presetId 字段，只有一段自由文本。
 * 逐字匹配不上就判成 custom —— 猜错比判成 custom 糟得多，
 * 后者只是少一个高亮，前者会让「点一下预设」把用户精修过的风格词冲掉。
 */
export function detectStylePreset(stylePrompt: string, negative: string): StylePresetId {
  const prompt = (stylePrompt ?? '').trim()
  const neg = (negative ?? '').trim()
  if (!prompt && !neg) return DEFAULT_STYLE_PRESET
  for (const preset of STYLE_PRESET_LIST) {
    if (preset.id === 'custom') continue
    if (preset.stylePrompt === prompt && preset.negative === neg) return preset.id
  }
  return 'custom'
}
