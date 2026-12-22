/**
 * 做 MG / 动效最常用的音效：按用途分组的清单（给 AI 看的参考）和常用说法 → 音效 id。
 *
 * 单独一个文件：mgSceneGuide（参考文档）、mgSound（按名字找音效）、动效文档的音效都要用，
 * 放哪一边都会让另一边反过来依赖一大块不相干的代码。
 * id 必须在内置音效目录里（lib/sfx/presets.ts，id 稳定）；自检会逐个核对。
 */

/** 按用途分组。note = 给 AI 的一句提示（长度、是不是一串、怎么卡时间） */
export const MG_SFX_GROUPS: Array<{ label: string; ids: string[]; note?: string }> = [
  { label: '入场弹出', ids: ['pop', 'bubble', 'popup', 'poof', 'swipe-text'] },
  {
    label: '气流 / 飞入 / 转场',
    ids: ['whoosh', 'whoosh-soft', 'swipe', 'whip', 'whoosh-up', 'whoosh-down', 'whoosh-heavy', 'zoom', 'zoom-out', 'flyby', 'reverse', 'tape-stop', 'rewind'],
    note: 'whoosh 一类前面有一段渐强：at 写气流最响的那一刻（动作最快 / 快到位），程序自动提前起声；tape-stop / rewind 从 at 开始'
  },
  {
    label: '砸下 / 重音 / 定格',
    ids: ['title-hit', 'impact', 'hit', 'punch', 'stamp', 'thud', 'snap', 'boom', 'cinematic-hit', 'braam', 'bass-drop', 'beat-kick'],
    note: 'at 写接触的那一帧；title-hit 前面自带一口「吸气」，也是按砸下那一下对齐'
  },
  { label: '铺垫 / 上升（配 dur）', ids: ['riser', 'tension', 'drone', 'shock', 'magic-charge', 'electric-charge', 'drop'], note: 'at 写冲到顶的那一刻（下一个重音），dur 是铺垫多长；drop 是往下收，从 at 开始' },
  {
    label: '数字 / 计时 / 打字 / 点击',
    ids: ['number-roll', 'click', 'tap', 'mouse-click', 'toggle', 'tick', 'clock', 'countdown', 'keyboard', 'type', 'typewriter', 'scroll', 'message-in', 'message-out', 'send'],
    note: '单下的：click / tap / toggle（逐格计数用它们，压到 -12 dB）；一串的从 at 开始：number-roll ≈0.9 秒滚动 + 一声叮，tick ≈1.5 秒滴答，clock ≈3.5 秒，countdown 三声 + 一声高音共 3 秒，keyboard / type ≈1.3 秒打字，typewriter ≈2.8 秒'
  },
  { label: '提示 / 结论 / 成功 / 错误', ids: ['ding', 'emphasis-ding', 'ding-ding', 'notify', 'notify-soft', 'success', 'correct', 'achievement', 'like', 'ta-da', 'reveal', 'error', 'warning'] },
  { label: '闪光 / 光扫 / 魔法', ids: ['sparkle', 'bling', 'light-sweep', 'magic-shimmer', 'fairy-dust', 'level-up-magic'] },
  { label: '故障 / 数据 / 科技', ids: ['glitch', 'glitch-cut', 'data'] },
  { label: '其它', ids: ['shutter', 'subtitle', 'coin', 'cash', 'page', 'game-1up', 'powerup-8bit', 'jump'] }
]

/**
 * 自动判断重音点（sfx/hitPoint.ts：开头就有声音 → 从 at 开始，从很轻开始渐强 → 最响处落在 at）判错的几个，按 id 指定。
 * - 蓄力：开头就有底噪，但用法是「冲到顶那一刻 = 释放」；
 * - 快速倒带：越倒越响，但用法是「倒带从 at 开始」；
 * - 数字滚动：前面是很轻的滚动声，最响的是最后那声叮，但用法是「数字开始滚的时候放」。
 * 场景代码里写了 align 的以写的为准。
 */
export const MG_SFX_ALIGN: Readonly<Record<string, 'peak' | 'start'>> = {
  'magic-charge': 'peak',
  'electric-charge': 'peak',
  rewind: 'start',
  'number-roll': 'start'
}

/** MG 常用的那些 id（按名字找音效时同分优先它们：做动画要的多半是界面 / 转场 / 冲击声，不是车铃鸟叫） */
export const MG_COMMON_SFX: ReadonlySet<string> = new Set(MG_SFX_GROUPS.flatMap((group) => group.ids))

/**
 * AI 常写的说法 → 音效 id（写的不是 id 时先查这里，再按名字 / 关键词打分找）。
 * 只收「按名字找容易找歪」的：「叮」按名字会先碰到「电车铃（叮叮）」，「弹出」会碰到「数据弹出」，
 * 「咔嚓」会碰到「剪辑咔嚓」（做动画说咔嚓多半是拍照），「滴」会碰到三秒多的「钟表滴答」（要的是短短一声提示音）。
 */
export const MG_SFX_ALIASES: Readonly<Record<string, string>> = {
  叮: 'ding',
  叮一声: 'ding',
  嗖: 'whoosh',
  呼: 'whoosh',
  气流: 'whoosh',
  飞入: 'whoosh',
  飞过: 'flyby',
  转场: 'whoosh-soft',
  划过: 'swipe',
  砸: 'title-hit',
  砸下: 'title-hit',
  砸入: 'title-hit',
  标题: 'title-hit',
  重音: 'impact',
  撞击: 'impact',
  冲击: 'impact',
  定格: 'punch',
  卡点: 'punch',
  鼓点: 'beat-kick',
  轰: 'boom',
  弹出: 'pop',
  啵: 'pop',
  入场: 'pop',
  滴答: 'clock',
  点击: 'click',
  计数: 'click',
  上升: 'riser',
  铺垫: 'riser',
  蓄力: 'magic-charge',
  悬疑: 'tension',
  紧张: 'tension',
  光扫: 'light-sweep',
  扫光: 'light-sweep',
  故障: 'glitch',
  数据: 'data',
  正确: 'correct',
  对勾: 'correct',
  错误: 'error',
  提示: 'notify',
  通知: 'notify',
  数字滚动: 'number-roll',
  滚数字: 'number-roll',
  拍照: 'shutter',
  咔嚓: 'shutter',
  闪烁: 'sparkle',
  滴: 'switch-on',
  嘀: 'switch-on',
  揭晓: 'reveal',
  结论: 'emphasis-ding',
  woosh: 'whoosh',
  swoosh: 'whoosh',
  swish: 'swipe',
  bell: 'ding',
  chime: 'notify',
  rise: 'riser'
}
