/* studio-visual.js —— MGStudio 画面组件：map 地图（包 MGKit.geo，合规画法）、illustration 线稿插画（Tabler 图标 + 手绘抖动 + 描线）、
 * icon 图标、seal 印章、image 图片（相框 / 撕纸 / 抠图 + 缓推）、particles 粒子、ghost 大字底纹、frame 边框角标。
 * 约定见 STUDIO-CONTRACT.md；地图数据包没装时降级画海陆轮廓并提醒（永远不会整屏空白）。
 */
(function () {
  const S = window.MGStudio
  if (!S || S.parts['studio-visual']) return
  S.part('studio-visual')
  const U = S.util
  const mk = (...a) => U.mk(...a)
  let uid = 0
  const nid = (p) => `mgs-${p}-${++uid}`

  // ───────────── 公共：脚本加载、根节点 ─────────────
  const loaded = new Map()
  function loadScript(src) {
    if (!loaded.has(src))
      loaded.set(
        src,
        new Promise((res, rej) => {
          if (Array.from(document.scripts).some((s) => s.getAttribute('src') === src)) return res()
          const el = document.createElement('script')
          el.src = src
          el.onload = () => res()
          el.onerror = () => rej(new Error('脚本加载失败：' + src))
          document.head.appendChild(el)
        })
      )
    return loaded.get(src)
  }
  async function loadScripts(list) {
    for (const s of list) await loadScript(s)
  }
  function rootOf(ctx, cls, style) {
    const inFlow = ctx.slot && (ctx.slot.kind === 'stack' || ctx.slot.kind === 'free')
    const el = mk('div', cls, ctx.el, Object.assign(inFlow ? { position: 'relative' } : { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' }, style || {}))
    const b = ctx.box()
    return { el, w: inFlow ? ctx.slot.rect.w : b.w, h: inFlow ? Math.min(ctx.slot.rect.h, ctx.H * 0.45) : b.h, inFlow }
  }

  // ───────────── 中文概念 → Tabler 图标名（弱模型直接写中文也能画） ─────────────
  const ICON_ZH = {
    城堡: 'building-castle', 城: 'building-castle', 长城: 'wall', 城墙: 'wall', 宫殿: 'building-pavilion', 皇宫: 'building-pavilion', 亭: 'building-pavilion', 塔: 'building-monument', 寺庙: 'torii', 庙: 'torii', 牌坊: 'building-arch', 桥: 'building-bridge',
    船: 'ship', 宝船: 'ship', 帆船: 'sailboat', 马: 'horse-toy', 帐篷: 'tent', 金字塔: 'pyramid', 龙: 'dragon', 火山: 'volcano', 山: 'mountain', 太阳: 'sun', 月亮: 'moon', 云: 'cloud', 雨: 'cloud-rain', 雪: 'snowflake', 火: 'flame', 水: 'droplet',
    叶子: 'leaf', 植物: 'plant', 树: 'tree', 森林: 'trees', 种子: 'seedling', 小麦: 'wheat', 粮食: 'wheat', 农业: 'wheat', 鱼: 'fish', 蝴蝶: 'butterfly', 动物: 'paw', 狗: 'dog', 猫: 'cat', 骆驼: 'horse-toy', 丝绸之路: 'route',
    书: 'book', 书籍: 'books', 典籍: 'books', 笔记: 'notebook', 文字: 'writing', 写作: 'writing', 笔: 'pencil', 毛笔: 'brush', 绘画: 'palette', 艺术: 'palette', 皇帝: 'crown', 王: 'crown', 皇冠: 'crown', 剑: 'sword', 战争: 'swords', 军队: 'shield', 盾: 'shield', 旗: 'flag', 旗帜: 'flag',
    地图: 'map', 疆域: 'map-2', 地点: 'map-pin', 世界: 'world', 地球: 'globe', 全球: 'globe', 指南针: 'compass', 路线: 'route', 道路: 'road', 汽车: 'car', 车: 'car', 公交: 'bus', 火车: 'train', 高铁: 'train', 飞机: 'plane', 火箭: 'rocket', 航天: 'rocket', 自行车: 'bike', 卡车: 'truck', 物流: 'truck', 港口: 'anchor',
    钱: 'coin', 金币: 'coins', 人民币: 'currency-yuan', 现金: 'cash', 钱包: 'wallet', 商业: 'businessplan', 图表: 'chart-bar', 增长: 'trending-up', 上涨: 'trending-up', 下跌: 'trending-down', 财报: 'report-money', 商店: 'building-store', 购物: 'shopping-cart', 银行: 'building-bank', 工厂: 'building-factory', 工业: 'building-factory', 城市: 'building-skyscraper', 大楼: 'building-skyscraper', 社区: 'building-community',
    人: 'user', 人们: 'users', 群众: 'users', 朋友: 'friends', 学校: 'school', 教育: 'school', 考试: 'certificate', 科举: 'certificate', 证书: 'certificate', 奖: 'award', 奖杯: 'trophy', 冠军: 'trophy', 奖牌: 'medal',
    想法: 'bulb', 灯泡: 'bulb', 创意: 'bulb', 大脑: 'brain', 思考: 'brain', 芯片: 'cpu', 机器人: 'robot', AI: 'robot', 人工智能: 'robot', 电脑: 'device-desktop', 手机: 'device-mobile', 网络: 'world-www', 互联网: 'world-www', 无线: 'wifi', 原子: 'atom', 科学: 'flask', 实验: 'flask', 显微镜: 'microscope', 基因: 'dna', DNA: 'dna',
    心: 'heart', 爱: 'heart', 健康: 'heartbeat', 医疗: 'stethoscope', 医生: 'stethoscope', 药: 'pill', 疫苗: 'vaccine', 时间: 'clock', 钟: 'clock', 沙漏: 'hourglass', 日历: 'calendar', 历史: 'history', 铃: 'bell', 钥匙: 'key', 锁: 'lock', 安全: 'lock', 法律: 'gavel', 法院: 'gavel', 公平: 'scale', 天平: 'scale', 家: 'home', 房子: 'home', 灯塔: 'building-lighthouse',
    温度: 'temperature', 电: 'bolt', 能源: 'bolt', 电池: 'battery-charging', 插头: 'plug', 风车: 'windmill', 风电: 'windmill', 石油: 'gas-station', 工具: 'tools', 锤子: 'hammer', 设置: 'settings', 目标: 'target', 拼图: 'puzzle', 广播: 'speakerphone', 喇叭: 'speakerphone', 消息: 'message', 聊天: 'messages', 邮件: 'mail', 电话: 'phone', 相机: 'camera', 电影: 'movie', 音乐: 'music', 麦克风: 'microphone', 新闻: 'news', 文件: 'file-text', 身份: 'id',
    对: 'check', 错: 'x', 警告: 'alert-triangle', 问题: 'question-mark', 信息: 'info-circle', 箭头: 'arrow-right', 循环: 'refresh', 无限: 'infinity', 回收: 'recycle', 环保: 'recycle', 闪光: 'sparkles', 星: 'star', 星星: 'star', 钻石: 'diamond', 礼物: 'gift', 气球: 'balloon', 庆祝: 'confetti', 开心: 'mood-smile', 难过: 'mood-sad', 点赞: 'thumb-up', 救护车: 'ambulance', 运动: 'run', 跑步: 'run', 游泳: 'swimming', 足球: 'ball-football', 拖拉机: 'tractor', 农民: 'tractor', 鸡蛋: 'egg', 面包: 'bread', 碗: 'bowl', 饭: 'bowl', 杯子: 'cup', 咖啡: 'coffee', 茶: 'cup', 酒: 'glass', 象棋: 'chess', 国际象棋: 'chess-king', 算盘: 'abacus', 计算: 'calculator', 尺子: 'ruler-measure', 波浪: 'ripple', 海浪: 'ripple', 海滩: 'beach', 仙人掌: 'cactus', 沙漠: 'cactus', 龙卷风: 'tornado'
  }
  function iconName(raw) {
    const s = String(raw || '').trim()
    if (!s) return ''
    if (ICON_ZH[s]) return ICON_ZH[s]
    const hit = Object.keys(ICON_ZH).find((k) => s.includes(k))
    if (hit && /[\u2E80-\u9FFF]/.test(s)) return ICON_ZH[hit]
    return s.toLowerCase().replace(/^ti[-_]/, '').replace(/[\s_]+/g, '-')
  }
  /** 手绘抖动滤镜（线稿用） */
  function wobbleFilter(svg, seed, scale) {
    const defs = U.svg('defs', {}, svg)
    const id = nid('wob')
    const f = U.svg('filter', { id, x: '-10%', y: '-10%', width: '120%', height: '120%' }, defs)
    U.svg('feTurbulence', { type: 'fractalNoise', baseFrequency: 0.06, numOctaves: 2, seed: (seed % 97) + 1, result: 'n' }, f)
    U.svg('feDisplacementMap', { in: 'SourceGraphic', in2: 'n', scale: scale, xChannelSelector: 'R', yChannelSelector: 'G' }, f)
    return id
  }

  // ───────────── icon 单个图标 ─────────────
  S.component('icon', {
    title: '图标',
    role: 'visual',
    prefer: 'title',
    aliases: ['图标', 'icon', '符号', 'symbol', 'pictogram'],
    desc: '一个大图标（Tabler 5000+ 线性图标，可以直接写中文：城墙 / 船 / 书 / 钱 / 芯片…），带底形和一行标签',
    props: {
      name: { type: 'icon', required: true, desc: '图标名（英文 Tabler 名，或常见中文概念）' },
      label: { type: 'text', max: 12 },
      shape: { type: 'enum', options: ['circle', 'square', 'blob', 'none'], default: 'circle' },
      color: { type: 'color', desc: '默认强调色' }
    },
    example: { type: 'icon', name: '长城', label: '修长城' },
    async build(ctx, p) {
      const R = rootOf(ctx, 'mgs-icon', { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: ctx.u * 1.6 })
      const D = Math.round(Math.min(R.w * 0.8, (R.inFlow ? ctx.H * 0.3 : R.h) * 0.62))
      const col = p.color ? ctx.color(p.color) : 'var(--accent)'
      const wrap = mk('div', 'mgs-icon-wrap', R.el, { position: 'relative', width: D, height: D, display: 'flex', alignItems: 'center', justifyContent: 'center' })
      let back = null
      if (p.shape !== 'none')
        back = mk('div', 'mgs-icon-back', wrap, { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', borderRadius: p.shape === 'square' ? 'calc(var(--radius) * 2.4)' : p.shape === 'blob' ? '46% 54% 58% 42% / 52% 44% 56% 48%' : '50%', background: `color-mix(in srgb, ${col} 14%, transparent)`, border: `${Math.max(2, ctx.u * 0.3)}px solid color-mix(in srgb, ${col} 55%, transparent)` })
      const name = iconName(p.name)
      const svg = await ctx.icon(name)
      if (svg) {
        U.css(svg, { width: D * 0.56, height: D * 0.56, position: 'relative', overflow: 'visible' })
        svg.setAttribute('stroke', 'currentColor')
        svg.setAttribute('stroke-width', '1.6')
        svg.style.color = col
        wrap.appendChild(svg)
      } else {
        ctx.warn(`没有图标「${p.name}」`, '换一个英文 Tabler 图标名（mg_reference topic=icons query=关键词 可以搜）')
        mk('div', '', wrap, { position: 'relative', fontFamily: ctx.font('display'), fontWeight: 900, fontSize: D * 0.42, color: col }).textContent = Array.from(String(p.name))[0] || '?'
      }
      let lab = null
      if (p.label) {
        lab = mk('div', 'mgs-icon-label', R.el, { fontFamily: ctx.font('title'), fontWeight: 800, fontSize: Math.round(U.clamp(D * 0.16, ctx.size('small'), ctx.size('h3'))), color: 'var(--fg)', textAlign: 'center' })
        ctx.setRich(lab, p.label)
      }
      return {
        enterDur: 1.0,
        enter(tl, at, o) {
          if (back) tl.fromTo(back, { scale: 0, rotation: -20 }, { scale: 1, rotation: 0, duration: o.dur, ease: ctx.ease('pop'), transformOrigin: '50% 50%' }, at)
          let end = at + o.dur
          if (svg) end = Math.max(end, ctx.draw(tl, svg, at + 0.1, { dur: 0.9, sound: false }))
          if (lab) tl.fromTo(lab, { opacity: 0, y: ctx.u * 1.5 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power3.out' }, at + 0.3)
          ctx.sfx('pop', at + 0.1)
          return end
        },
        hold(tl, from, to) {
          tl.fromTo(wrap, { y: 0 }, { y: -ctx.u * 0.8, duration: 1.6, ease: 'sine.inOut', yoyo: true, repeat: Math.max(1, Math.floor((to - from) / 1.6)) }, from)
        }
      }
    }
  })

  // ───────────── illustration 线稿插画 ─────────────
  S.component('illustration', {
    title: '线稿插画',
    role: 'visual',
    prefer: 'title',
    aliases: ['插画', '插图', '线稿', '简笔画', '画', 'drawing', 'illust', 'sketch', 'doodle', 'lineart', 'props', '道具'],
    desc: '用 1–4 个线性图标拼出简笔插画（长城、船、骆驼、书…可直接写中文），线条一笔笔画出来；ink 风格有手绘抖动和墨晕底',
    props: {
      icons: { type: 'list', required: true, alias: ['items', 'names', 'icon'], desc: '["长城", "骆驼"] 或 Tabler 英文名' },
      labels: { type: 'list', desc: '每个图标下面的小字（可选）' },
      style: { type: 'enum', options: ['auto', 'ink', 'line', 'duotone', 'badge'], default: 'auto', desc: 'auto：纸感主题用 ink，其它用 line' },
      arrange: { type: 'enum', options: ['auto', 'hero', 'row', 'scene'], default: 'auto', desc: 'hero 一个大的；row 一排；scene 站在一条地平线上' },
      color: { type: 'color' }
    },
    example: { type: 'illustration', icons: ['长城', '骆驼', '船'], labels: ['修长城', '通西域', '下西洋'], arrange: 'scene' },
    async build(ctx, p) {
      const names = (p.icons || []).slice(0, 4)
      if ((p.icons || []).length > 4) ctx.warn('插画最多放 4 个图标，多的没画')
      const n = names.length || 1
      const R = rootOf(ctx, 'mgs-illus', { display: 'flex', alignItems: 'center', justifyContent: 'center' })
      const paperish = /paper|ink|cartoon|editorial/.test(ctx.theme.name) || !ctx.theme.dark
      const style = p.style === 'auto' ? (/paper-ink/.test(ctx.theme.name) ? 'ink' : paperish ? 'line' : 'line') : p.style
      const arrange = p.arrange === 'auto' ? (n === 1 ? 'hero' : 'row') : p.arrange
      const col = p.color ? ctx.color(p.color) : style === 'ink' ? 'var(--fg)' : 'var(--fg)'
      const H = R.inFlow ? ctx.H * 0.36 : R.h
      const size = Math.round(arrange === 'hero' ? Math.min(R.w, H) * 0.72 : Math.min((R.w / n) * 0.8, H * (p.labels ? 0.52 : 0.62)))
      const row = mk('div', 'mgs-illus-row', R.el, { position: 'relative', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: Math.round(size * 0.12), width: '100%' })
      const pieces = []
      for (let i = 0; i < names.length; i++) {
        const cell = mk('div', 'mgs-illus-cell', row, { position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: ctx.u * 1.2 })
        const holder = mk('div', '', cell, { position: 'relative', width: size, height: size })
        let wash = null
        if (style === 'ink' || style === 'duotone' || style === 'badge') {
          wash = mk('div', 'mgs-illus-wash', holder, {
            position: 'absolute',
            left: '6%',
            top: '8%',
            width: '88%',
            height: '88%',
            borderRadius: style === 'badge' ? '50%' : '48% 52% 44% 56% / 55% 45% 55% 45%',
            background: style === 'ink' ? 'radial-gradient(closest-side, color-mix(in srgb, var(--fg) 13%, transparent), color-mix(in srgb, var(--fg) 6%, transparent) 70%, transparent)' : style === 'badge' ? 'var(--accent)' : 'color-mix(in srgb, var(--accent) 22%, transparent)'
          })
        }
        const nm = iconName(names[i])
        const svg = await ctx.icon(nm)
        if (!svg) {
          ctx.warn(`插画里没有图标「${names[i]}」`, '换成英文 Tabler 名，或更常见的中文词（mg_reference topic=icons 可以搜）')
          continue
        }
        U.css(svg, { position: 'absolute', left: '8%', top: '8%', width: '84%', height: '84%', overflow: 'visible', color: style === 'badge' ? 'var(--bg)' : col })
        svg.setAttribute('stroke', 'currentColor')
        svg.setAttribute('stroke-width', style === 'ink' ? '1.25' : '1.4')
        if (style === 'ink') svg.setAttribute('filter', `url(#${wobbleFilter(svg, ctx.seed + i * 7, 0.9)})`)
        holder.appendChild(svg)
        let lab = null
        if (p.labels && p.labels[i]) {
          lab = mk('div', 'mgs-illus-label', cell, { fontFamily: ctx.font(style === 'ink' ? 'hand' : 'title'), fontWeight: style === 'ink' ? 400 : 700, fontSize: Math.round(U.clamp(size * 0.16, ctx.size('small'), ctx.size('h3'))), color: 'var(--fg)', whiteSpace: 'nowrap' })
          ctx.setRich(lab, String(p.labels[i]))
        }
        pieces.push({ cell, holder, wash, svg, lab })
      }
      let ground = null
      if (arrange === 'scene') {
        ground = U.svg('svg', { width: R.w, height: ctx.u * 3, viewBox: `0 0 ${R.w} 30`, preserveAspectRatio: 'none' }, R.el)
        U.css(ground, { position: 'absolute', left: 0, top: `calc(50% + ${Math.round(size * 0.46)}px)`, overflow: 'visible' })
        const pts = []
        for (let k = 0; k <= 12; k++) pts.push([(R.w * k) / 12, 15 + (ctx.rand(k + 40) - 0.5) * 8])
        U.svg('path', { d: S.fx && S.fx.openSmooth ? S.fx.openSmooth(pts) : 'M0 15H' + R.w, style: `fill:none;stroke:${col};stroke-width:3;stroke-linecap:round;opacity:.7` }, ground)
      }
      if (!pieces.length) {
        mk('div', '', R.el, { fontSize: ctx.size('h3'), color: 'var(--muted)' }).textContent = names.join(' · ')
        return {}
      }
      return {
        enterDur: 1.6,
        enter(tl, at) {
          let end = at
          if (ground) end = Math.max(end, ctx.draw(tl, ground, at, { dur: 0.9, sound: false }))
          pieces.forEach((pc, i) => {
            const t = at + i * 0.35
            if (pc.wash) tl.fromTo(pc.wash, { scale: 0.3, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.9, ease: 'power2.out', transformOrigin: '50% 50%' }, t)
            end = Math.max(end, ctx.draw(tl, pc.svg, t + 0.1, { dur: 1.2, total: 0.6, sound: i === 0 }))
            if (pc.lab) tl.fromTo(pc.lab, { opacity: 0, y: ctx.u }, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' }, t + 0.7)
          })
          return end
        },
        hold(tl, from, to) {
          pieces.forEach((pc, i) => tl.fromTo(pc.holder, { y: 0, rotation: 0 }, { y: -ctx.u * 0.6, rotation: i % 2 ? 1.2 : -1.2, duration: 1.8 + i * 0.3, ease: 'sine.inOut', yoyo: true, repeat: Math.max(1, Math.floor((to - from) / 1.9)), transformOrigin: '50% 90%' }, from + i * 0.2))
        }
      }
    }
  })

  // ───────────── seal 印章 ─────────────
  S.component('seal', {
    title: '印章',
    role: 'text',
    aliases: ['印章', '印', '章', '钤印', 'stamp', 'chop', 'badge-seal'],
    desc: '朱砂印章（1–4 个字），盖章动作 + 音效；放在标题旁边点题（「统一」「盛世」「第一」）',
    props: {
      text: { type: 'text', required: true, max: 4, desc: '1–4 个字' },
      shape: { type: 'enum', options: ['square', 'round'], default: 'square' },
      style: { type: 'enum', options: ['solid', 'outline'], default: 'solid', desc: 'solid 白文（红底白字）；outline 朱文（红字红框）' },
      size: { type: 'enum', options: ['s', 'm', 'l'], default: 'm' },
      color: { type: 'color', desc: '默认强调色（朱砂红）' }
    },
    example: { type: 'seal', text: '一统' },
    build(ctx, p) {
      const chars = Array.from(ctx.plain(p.text)).filter((c) => c.trim()).slice(0, 4)
      const D = Math.round(Math.min(ctx.W, ctx.H) * { s: 0.09, m: 0.13, l: 0.2 }[p.size || 'm'])
      const col = p.color ? ctx.color(p.color) : 'var(--accent)'
      const solid = p.style !== 'outline'
      const holder = mk('div', 'mgs-seal', ctx.el, { width: D, height: D, position: 'relative', flex: 'none' })
      const svg = U.svg('svg', { width: D, height: D, viewBox: '0 0 100 100' }, holder)
      U.css(svg, { overflow: 'visible' })
      const defs = U.svg('defs', {}, svg)
      const fid = nid('seal')
      const f = U.svg('filter', { id: fid, x: '-8%', y: '-8%', width: '116%', height: '116%' }, defs)
      U.svg('feTurbulence', { type: 'fractalNoise', baseFrequency: 0.09, numOctaves: 2, seed: (ctx.seed % 89) + 3, result: 't' }, f)
      U.svg('feDisplacementMap', { in: 'SourceGraphic', in2: 't', scale: 2.6, xChannelSelector: 'R', yChannelSelector: 'G', result: 'd' }, f)
      U.svg('feTurbulence', { type: 'fractalNoise', baseFrequency: 0.55, numOctaves: 1, seed: (ctx.seed % 53) + 9, result: 'g' }, f)
      U.svg('feColorMatrix', { in: 'g', type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.4 1.75', result: 'm' }, f)
      U.svg('feComposite', { in: 'd', in2: 'm', operator: 'in' }, f)
      const g = U.svg('g', { filter: `url(#${fid})` }, svg)
      const round = p.shape === 'round'
      if (round) U.svg('circle', { cx: 50, cy: 50, r: 46, style: solid ? `fill:${col}` : `fill:none;stroke:${col};stroke-width:5` }, g)
      else U.svg('rect', { x: 4, y: 4, width: 92, height: 92, rx: 6, style: solid ? `fill:${col}` : `fill:none;stroke:${col};stroke-width:5` }, g)
      if (!solid) {
        if (round) U.svg('circle', { cx: 50, cy: 50, r: 39, style: `fill:none;stroke:${col};stroke-width:1.6` }, g)
        else U.svg('rect', { x: 11, y: 11, width: 78, height: 78, rx: 3, style: `fill:none;stroke:${col};stroke-width:1.6` }, g)
      }
      const ink = solid ? 'var(--bg)' : col
      const font = ctx.font('hand')
      const place = (ch, x, y, s) => {
        const t = U.svg('text', { x, y, 'text-anchor': 'middle', 'dominant-baseline': 'central', style: `fill:${ink};font-family:${font};font-weight:700;font-size:${s}px` }, g)
        t.textContent = ch
      }
      const n = chars.length
      if (n <= 1) place(chars[0] || '印', 50, 52, 62)
      else if (n === 2) {
        place(chars[0], 50, 30, 40)
        place(chars[1], 50, 72, 40)
      } else if (n === 3) {
        place(chars[0], 68, 30, 34)
        place(chars[1], 68, 71, 34)
        place(chars[2], 30, 51, 44)
      } else {
        place(chars[0], 70, 30, 36)
        place(chars[1], 70, 72, 36)
        place(chars[2], 30, 30, 36)
        place(chars[3], 30, 72, 36)
      }
      return { target: holder, defaultEnter: 'stamp', sfx: false }
    },
    defaultEnter: 'stamp'
  })

  // ───────────── image 图片 ─────────────
  S.component('image', {
    title: '图片',
    role: 'visual',
    prefer: 'split',
    aliases: ['图片', '照片', '图', 'photo', 'picture', 'img', '画面', '素材'],
    desc: '素材图（AI 生图 / 用户素材，写 asset 名）；相框样式 + 停留时缓慢推近（Ken Burns）；透明 PNG 用 cutout（带投影）',
    props: {
      asset: { type: 'asset', required: true, alias: ['src', 'key'], desc: '素材名（compose_mg_scene 的 assets 里登记的 key）' },
      frame: { type: 'enum', options: ['photo', 'polaroid', 'circle', 'torn', 'cutout', 'full', 'none'], default: 'photo' },
      fit: { type: 'enum', options: ['cover', 'contain'], default: 'cover' },
      move: { type: 'enum', options: ['in', 'out', 'left', 'right', 'none'], default: 'in', desc: '停留时的镜头：推近 / 拉远 / 平移' },
      caption: { type: 'text', max: 24 },
      focus: { type: 'string', default: '50% 50%', desc: '裁切焦点（CSS object-position）' }
    },
    example: { type: 'image', asset: 'img1', frame: 'polaroid', caption: '敦煌莫高窟' },
    build(ctx, p) {
      const R = rootOf(ctx, 'mgs-image', { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: ctx.u * 1.4 })
      const url = ctx.asset(p.asset) || (/^(kb-media|kb-mg|data):/.test(p.asset || '') ? p.asset : '')
      const full = p.frame === 'full'
      const H = R.inFlow ? ctx.H * 0.4 : R.h
      let w = full ? R.w : R.w * (p.frame === 'polaroid' ? 0.78 : 0.92)
      let h = full ? H : H * (p.caption ? 0.8 : 0.9)
      if (p.frame === 'circle') w = h = Math.min(w, h)
      const card = mk('div', 'mgs-image-card', R.el, { position: 'relative', width: w, height: h, flex: 'none' })
      const view = mk('div', 'mgs-image-view', card, { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', overflow: 'hidden', background: 'color-mix(in srgb, var(--fg) 8%, transparent)' })
      if (p.frame === 'photo') U.css(view, { borderRadius: 'var(--radius)', boxShadow: '0 24px 60px rgba(0,0,0,0.28)', outline: '2px solid color-mix(in srgb, var(--fg) 12%, transparent)' })
      if (p.frame === 'polaroid') {
        U.css(card, { padding: `${w * 0.035}px ${w * 0.035}px ${w * 0.12}px`, background: '#fbf8f1', boxShadow: '0 22px 50px rgba(0,0,0,0.3)', transform: `rotate(${(ctx.rand(1) - 0.5) * 5}deg)` })
        U.css(view, { position: 'relative', width: '100%', height: '100%' })
      }
      if (p.frame === 'circle') U.css(view, { borderRadius: '50%', border: `${Math.max(4, ctx.u * 0.5)}px solid var(--accent)` })
      if (p.frame === 'torn') {
        const pts = []
        const k = 26
        for (let i = 0; i <= k; i++) pts.push(`${(i / k) * 100}% ${2 + ctx.rand(i) * 3.5}%`)
        for (let i = 0; i <= k; i++) pts.push(`${100 - ctx.rand(i + 50) * 2.5}% ${(i / k) * 100}%`)
        for (let i = k; i >= 0; i--) pts.push(`${(i / k) * 100}% ${100 - 2 - ctx.rand(i + 100) * 3.5}%`)
        for (let i = k; i >= 0; i--) pts.push(`${ctx.rand(i + 150) * 2.5}% ${(i / k) * 100}%`)
        U.css(view, { clipPath: `polygon(${pts.join(',')})` })
        U.css(card, { filter: 'drop-shadow(0 16px 30px rgba(0,0,0,0.3))' })
      }
      if (p.frame === 'cutout') U.css(view, { background: 'transparent', overflow: 'visible', filter: 'drop-shadow(0 22px 34px rgba(0,0,0,0.35))' })
      let img = null
      if (url) {
        img = mk('img', 'mgs-image-img', view, { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', objectFit: p.frame === 'cutout' ? 'contain' : p.fit, objectPosition: p.focus || '50% 50%' })
        img.src = url
      } else {
        ctx.warn(`图片素材「${p.asset}」没找到`, '先生成 / 导入图片，再在 compose_mg_scene 的 assets 里登记这个 key')
        mk('div', '', view, { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)', fontSize: ctx.size('body') }).textContent = '（缺图：' + (p.asset || '') + '）'
      }
      let cap = null
      if (p.caption) {
        cap = mk('div', 'mgs-image-cap', p.frame === 'polaroid' ? card : R.el, p.frame === 'polaroid' ? { position: 'absolute', left: 0, right: 0, bottom: w * 0.03, textAlign: 'center', fontFamily: ctx.font('hand'), fontSize: Math.round(w * 0.055), color: '#2a2520' } : { fontFamily: ctx.font('title'), fontWeight: 700, fontSize: ctx.size('small'), color: 'var(--muted)' })
        ctx.setRich(cap, p.caption)
      }
      return {
        enterDur: 0.9,
        enter(tl, at, o) {
          if (p.frame === 'torn' || p.frame === 'full') tl.fromTo(card, { opacity: 0, scale: 1.04 }, { opacity: 1, scale: 1, duration: o.dur, ease: 'power2.out' }, at)
          else tl.fromTo(card, { opacity: 0, y: ctx.u * 4, scale: 0.94 }, { opacity: 1, y: 0, scale: 1, duration: o.dur, ease: o.ease }, at)
          if (cap) tl.fromTo(cap, { opacity: 0 }, { opacity: 1, duration: 0.5 }, at + 0.35)
          ctx.sfx('whoosh', at + 0.1)
          return at + o.dur
        },
        hold(tl, from, to) {
          if (!img || p.move === 'none') return
          const d = to - from
          const v = { in: [{ scale: 1 }, { scale: 1.09 }], out: [{ scale: 1.1 }, { scale: 1 }], left: [{ scale: 1.08, xPercent: 2 }, { scale: 1.08, xPercent: -2 }], right: [{ scale: 1.08, xPercent: -2 }, { scale: 1.08, xPercent: 2 }] }[p.move || 'in']
          tl.fromTo(img, v[0], Object.assign({}, v[1], { duration: d, ease: 'none' }), from)
        }
      }
    }
  })

  // ───────────── particles 粒子（装饰） ─────────────
  S.component('particles', {
    title: '粒子',
    role: 'decor',
    aliases: ['粒子', '光点', '飘雪', '火星', '花瓣', '彩纸', 'dust', 'embers', 'snow', 'sparkles', 'confetti', 'petals', 'bubbles'],
    desc: '整屏氛围粒子：dust 浮尘 / embers 火星上升 / snow 飘雪 / sparkles 闪光 / petals 花瓣 / bubbles 气泡 / confetti 彩纸爆开（配 at）',
    props: {
      kind: { type: 'enum', options: ['dust', 'embers', 'snow', 'sparkles', 'petals', 'bubbles', 'confetti'], default: 'dust' },
      count: { type: 'number', default: 40, min: 5, max: 120 },
      color: { type: 'color', desc: '默认按种类（火星橙、雪白、彩纸多色…）' },
      opacity: { type: 'number', default: 0.8, min: 0.1, max: 1 }
    },
    example: { type: 'particles', kind: 'embers', count: 50 },
    build(ctx, p) {
      const layer = mk('div', 'mgs-particles', ctx.el, { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', overflow: 'hidden', pointerEvents: 'none', opacity: p.opacity })
      const W = ctx.W
      const H = ctx.H
      const kind = p.kind
      const pal = { dust: ['var(--fg)'], embers: ['#ffb45a', '#ff7a3d', '#ffd98a'], snow: ['#ffffff'], sparkles: ['var(--accent)', '#fff6d5'], petals: ['#f7a8b8', '#ffd1dc', '#f58fa6'], bubbles: ['color-mix(in srgb, var(--accent2) 60%, #fff)'], confetti: ['var(--accent)', 'var(--accent2)', 'var(--accent3)', '#ffffff', 'var(--fg)'] }[kind]
      const colors = p.color ? [ctx.color(p.color)] : pal
      const parts = []
      const n = Math.round(p.count)
      for (let i = 0; i < n; i++) {
        const r = (k) => ctx.rand(i * 11 + k)
        const size = { dust: 0.18 + r(1) * 0.3, embers: 0.2 + r(1) * 0.45, snow: 0.25 + r(1) * 0.55, sparkles: 0.6 + r(1) * 1.1, petals: 0.9 + r(1) * 0.9, bubbles: 0.6 + r(1) * 1.6, confetti: 0.5 + r(1) * 0.7 }[kind] * ctx.u
        const c = colors[Math.floor(r(2) * colors.length) % colors.length]
        let el
        if (kind === 'sparkles') {
          el = U.svg('svg', { viewBox: '-10 -10 20 20', width: size * 2, height: size * 2 }, layer)
          U.svg('path', { d: 'M0 -10 C1 -2 2 -1 10 0 C2 1 1 2 0 10 C-1 2 -2 1 -10 0 C-2 -1 -1 -2 0 -10Z', style: `fill:${c}` }, el)
          U.css(el, { position: 'absolute', overflow: 'visible' })
        } else {
          el = mk('div', '', layer, { position: 'absolute', width: kind === 'confetti' ? size * 0.7 : size, height: kind === 'petals' ? size * 0.62 : size, background: kind === 'bubbles' ? 'transparent' : c, border: kind === 'bubbles' ? `2px solid ${c}` : 'none', borderRadius: kind === 'confetti' ? '2px' : kind === 'petals' ? '70% 0 70% 0' : '50%', boxShadow: kind === 'embers' ? `0 0 ${size * 2}px ${c}` : 'none' })
        }
        parts.push({ el, x: r(3) * W, y: r(4) * H, s: size, r })
        U.css(el, { left: parts[i].x, top: parts[i].y })
      }
      return {
        enter(tl, at) {
          if (kind !== 'confetti') tl.fromTo(layer, { opacity: 0 }, { opacity: p.opacity, duration: 0.8 }, at)
          return at + 0.1
        },
        hold(tl, from, to) {
          const D = Math.max(0.5, to - from)
          for (const q of parts) {
            const r = q.r
            if (kind === 'confetti') {
              const t0 = from
              const ang = -Math.PI / 2 + (r(5) - 0.5) * 2.2
              const sp = (0.35 + r(6) * 0.5) * H
              const dx = Math.cos(ang) * sp
              const dy = Math.sin(ang) * sp
              U.css(q.el, { left: W * 0.5, top: H * 0.62 })
              tl.fromTo(q.el, { x: 0, y: 0, rotation: 0, opacity: 1 }, { keyframes: [{ x: dx * 0.8, y: dy * 0.8, rotation: 240 * (r(7) - 0.5), duration: 0.45, ease: 'power3.out' }, { x: dx, y: dy + H * 0.55, rotation: 720 * (r(8) - 0.5), opacity: 0, duration: Math.min(2.4, D - 0.45), ease: 'power1.in' }] }, t0 + r(9) * 0.1)
              continue
            }
            const speed = { dust: 0.03, embers: 0.2, snow: 0.12, sparkles: 0, petals: 0.1, bubbles: -0.1 }[kind] * H
            const dirY = kind === 'embers' || kind === 'bubbles' ? -1 : 1
            const travel = kind === 'embers' || kind === 'bubbles' ? Math.abs(speed) * D * (0.6 + r(10)) : speed * D * (0.6 + r(10))
            const sway = (kind === 'dust' ? 0.02 : 0.035) * W * (r(11) - 0.5) * 2
            if (kind === 'sparkles') {
              const reps = Math.max(1, Math.floor(D / 1.2))
              tl.fromTo(q.el, { scale: 0, rotation: 0, transformOrigin: '50% 50%' }, { scale: 1, rotation: 90, duration: 0.6, ease: 'sine.inOut', yoyo: true, repeat: reps * 2 - 1 }, from + r(12) * 1.2)
              continue
            }
            tl.fromTo(q.el, { x: 0, y: 0, rotation: 0 }, { x: sway, y: dirY * travel, rotation: kind === 'petals' ? 360 * (r(13) - 0.5) : 0, duration: D, ease: 'none' }, from)
            if (kind === 'embers' || kind === 'dust')
              tl.fromTo(q.el, { opacity: 0.2 + r(14) * 0.4 }, { opacity: 0.9, duration: 0.8 + r(15), ease: 'sine.inOut', yoyo: true, repeat: Math.max(1, Math.floor(D / 1.2)) }, from + r(16) * 0.8)
          }
          if (kind === 'confetti') ctx.sfx('sparkle', from + 0.05)
        }
      }
    }
  })

  // ───────────── ghost 巨大淡字底纹（装饰） ─────────────
  S.component('ghost', {
    title: '大字底纹',
    role: 'decor',
    aliases: ['底纹', '水印', '背景字', '大字', 'watermark', 'backdrop-text', 'ghost-text'],
    desc: '画面后面一个巨大的淡字 / 词（章节字、年份、关键词），慢慢漂移，给画面加层次',
    props: {
      text: { type: 'text', required: true, max: 8 },
      side: { type: 'enum', options: ['right', 'left', 'center'], default: 'right' },
      opacity: { type: 'number', default: 0.1, min: 0.03, max: 0.3 },
      font: { type: 'enum', options: ['display', 'title', 'serif', 'hand'], default: 'display' }
    },
    example: { type: 'ghost', text: '秦' },
    build(ctx, p) {
      const n = Array.from(ctx.plain(p.text)).length
      const fs = Math.round(Math.min(ctx.H * 0.78, (ctx.W * 0.8) / Math.max(1, n)))
      const el = mk('div', 'mgs-ghost', ctx.el, { position: 'absolute', top: ctx.H * 0.5 - fs * 0.58, fontFamily: ctx.font(p.font), fontWeight: ctx.weight(p.font), fontSize: fs, lineHeight: 1.1, color: 'var(--fg)', opacity: p.opacity, whiteSpace: 'nowrap', pointerEvents: 'none' })
      if (p.side === 'left') el.style.left = -fs * 0.08 + 'px'
      else if (p.side === 'center') U.css(el, { left: 0, width: '100%', textAlign: 'center' })
      else el.style.right = -fs * 0.08 + 'px'
      el.textContent = ctx.plain(p.text)
      return {
        enter(tl, at) {
          tl.fromTo(el, { opacity: 0, scale: 1.08 }, { opacity: p.opacity, scale: 1, duration: 1.4, ease: 'power2.out' }, at)
          return at + 0.2
        },
        hold(tl, from, to) {
          tl.fromTo(el, { x: 0 }, { x: (p.side === 'left' ? 1 : -1) * ctx.W * 0.025, duration: to - from, ease: 'none' }, from)
        }
      }
    }
  })

  // ───────────── frame 边框 / 角标（装饰） ─────────────
  S.component('frame', {
    title: '边框角标',
    role: 'decor',
    aliases: ['边框', '角标', '取景框', 'border', 'corners', 'hud'],
    desc: '画面四角的取景角标 / 细边框 / 双线框，让画面更「设计过」',
    props: {
      style: { type: 'enum', options: ['corners', 'border', 'double'], default: 'corners' },
      color: { type: 'color', desc: '默认强调色' }
    },
    example: { type: 'frame', style: 'double' },
    build(ctx, p) {
      const col = p.color ? ctx.color(p.color) : 'var(--accent)'
      const els = []
      const inset = ctx.u * 2.6
      if (p.style === 'corners' && S.fx && S.fx.hudCorners) els.push(...S.fx.hudCorners(ctx, ctx.el, { color: col, inset, opacity: 0.8 }).els)
      else {
        els.push(mk('div', '', ctx.el, { position: 'absolute', left: inset, top: inset, right: inset, bottom: inset, border: `${Math.max(2, ctx.u * 0.22)}px solid ${col}`, opacity: 0.7 }))
        if (p.style === 'double') els.push(mk('div', '', ctx.el, { position: 'absolute', left: inset + ctx.u, top: inset + ctx.u, right: inset + ctx.u, bottom: inset + ctx.u, border: `1px solid ${col}`, opacity: 0.55 }))
      }
      return {
        enter(tl, at) {
          tl.fromTo(els, { opacity: 0, scale: 1.03 }, { opacity: 0.8, scale: 1, duration: 0.8, ease: 'power2.out', stagger: 0.05, transformOrigin: '50% 50%' }, at)
          return at + 0.2
        }
      }
    }
  })

  // ───────────── map 地图 ─────────────
  // 常用地名 → [经, 纬]（古都、丝路、郑和、名城、世界大城市）；也可以直接写 { name, lon, lat }
  const PLACES = {
    长安: [108.94, 34.34], 西安: [108.94, 34.34], 咸阳: [108.71, 34.33], 洛阳: [112.45, 34.62], 开封: [114.31, 34.8], 汴京: [114.31, 34.8], 南京: [118.8, 32.06], 建康: [118.8, 32.06], 金陵: [118.8, 32.06], 北京: [116.4, 39.9], 大都: [116.4, 39.9], 杭州: [120.16, 30.27], 临安: [120.16, 30.27], 安阳: [114.39, 36.1], 殷: [114.39, 36.1], 曲阜: [116.99, 35.58], 成都: [104.07, 30.67], 重庆: [106.55, 29.56], 武汉: [114.3, 30.59], 广州: [113.26, 23.13], 泉州: [118.68, 24.87], 福州: [119.3, 26.08], 上海: [121.47, 31.23], 天津: [117.2, 39.12], 沈阳: [123.43, 41.8], 哈尔滨: [126.64, 45.76], 长沙: [112.94, 28.23], 昆明: [102.83, 24.88], 拉萨: [91.13, 29.65], 乌鲁木齐: [87.62, 43.83], 兰州: [103.83, 36.06], 敦煌: [94.66, 40.14], 嘉峪关: [98.29, 39.77], 玉门关: [93.86, 40.35], 酒泉: [98.49, 39.73], 武威: [102.64, 37.93], 张掖: [100.45, 38.93], 吐鲁番: [89.18, 42.95], 高昌: [89.53, 42.85], 喀什: [75.99, 39.47], 楼兰: [89.9, 40.5], 龟兹: [82.96, 41.72], 于阗: [79.92, 37.11], 太原: [112.55, 37.87], 大同: [113.3, 40.08], 郑州: [113.62, 34.75], 济南: [117.0, 36.67], 青岛: [120.38, 36.07], 厦门: [118.09, 24.48], 深圳: [114.06, 22.54], 香港: [114.17, 22.32], 澳门: [113.54, 22.2], 台北: [121.56, 25.04], 海口: [110.35, 20.02], 呼和浩特: [111.75, 40.84], 银川: [106.23, 38.49], 西宁: [101.78, 36.62], 贵阳: [106.63, 26.65], 南宁: [108.37, 22.82], 南昌: [115.86, 28.68], 合肥: [117.23, 31.82], 苏州: [120.59, 31.3], 扬州: [119.41, 32.39],
    撒马尔罕: [66.97, 39.65], 布哈拉: [64.42, 39.77], 巴格达: [44.36, 33.31], 君士坦丁堡: [28.98, 41.01], 伊斯坦布尔: [28.98, 41.01], 罗马: [12.5, 41.9], 雅典: [23.73, 37.98], 开罗: [31.24, 30.04], 亚历山大: [29.92, 31.2], 麦加: [39.83, 21.42], 德黑兰: [51.39, 35.69], 那烂陀: [85.44, 25.14], 德里: [77.21, 28.61], 加尔各答: [88.36, 22.57], 科伦坡: [79.86, 6.93], 古里: [75.78, 11.25], 卡利卡特: [75.78, 11.25], 马六甲: [102.25, 2.19], 满剌加: [102.25, 2.19], 霍尔木兹: [56.27, 27.16], 摩加迪沙: [45.34, 2.04], 蒙巴萨: [39.67, -4.04], 马林迪: [40.12, -3.22], 苏门答腊: [98.67, 3.59], 爪哇: [110.37, -7.8], 占城: [109.2, 13.77], 长崎: [129.87, 32.75], 京都: [135.77, 35.01], 东京: [139.69, 35.69], 首尔: [126.98, 37.57], 平壤: [125.74, 39.03], 乌兰巴托: [106.92, 47.92], 哈拉和林: [102.8, 47.2], 莫斯科: [37.62, 55.76], 伦敦: [-0.13, 51.51], 巴黎: [2.35, 48.86], 柏林: [13.4, 52.52], 马德里: [-3.7, 40.42], 里斯本: [-9.14, 38.72], 纽约: [-74.0, 40.71], 华盛顿: [-77.04, 38.9], 洛杉矶: [-118.24, 34.05], 旧金山: [-122.42, 37.77], 墨西哥城: [-99.13, 19.43], 里约热内卢: [-43.2, -22.91], 悉尼: [151.21, -33.87], 新加坡: [103.82, 1.35], 曼谷: [100.5, 13.76], 河内: [105.85, 21.03], 雅加达: [106.85, -6.21], 迪拜: [55.27, 25.2], 孟买: [72.88, 19.08], 开普敦: [18.42, -33.92], 内罗毕: [36.82, -1.29], 拉各斯: [3.38, 6.52]
  }
  const REGIONS = { china: [[73, 17], [135, 54]], asia: [[55, -10], [150, 60]], world: null, europe: [[-12, 34], [45, 66]], silkroad: [[20, 20], [125, 50]], 'east-asia': [[95, 15], [145, 50]], 'southeast-asia': [[92, -11], [141, 24]], 'middle-east': [[24, 10], [65, 42]], africa: [[-20, -36], [55, 38]], americas: [[-130, -56], [-32, 60]] }
  function coordOf(x, ctx) {
    if (Array.isArray(x) && x.length >= 2 && Number.isFinite(+x[0])) return [+x[0], +x[1]]
    if (x && typeof x === 'object') {
      if (Number.isFinite(+x.lon) && Number.isFinite(+x.lat)) return [+x.lon, +x.lat]
      if (x.name) return coordOf(x.name, ctx)
    }
    const s = String(x || '').trim()
    if (PLACES[s]) return PLACES[s]
    const k = Object.keys(PLACES).find((n) => s.includes(n) || n.includes(s))
    if (k) return PLACES[k]
    if (ctx) ctx.warn(`地名「${s}」不在内置地名表里`, '写成 { name:"地名", lon: 经度, lat: 纬度 }')
    return null
  }
  const nameOf = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x.label || x.name || '' : Array.isArray(x) ? '' : String(x || ''))

  S.component('map', {
    title: '地图',
    role: 'visual',
    prefer: 'visual',
    aliases: ['地图', '疆域', '疆域图', '路线图', '行政区', 'map', 'geo', 'route-map', 'territory'],
    desc: '合规地图（中国标准画法由地图工具包负责）：高亮省份 / 国家并从都城扩散显现、标地名、画路线（带行进的亮点）、镜头缓推。中国省级高亮需要 china 数据包；没装会降级只画海陆轮廓并提醒',
    props: {
      scope: { type: 'enum', options: ['china', 'world', 'asia', 'east-asia', 'southeast-asia', 'silkroad', 'middle-east', 'europe', 'africa', 'americas'], default: 'china', desc: '画哪片区域' },
      highlight: { type: 'list', desc: '高亮：中国范围写省名（["陕西","河南"]，合成一片疆域），其它范围写国家名' },
      capital: { type: 'string', desc: '疆域从哪里扩散出来（地名，默认第一个地名 / 区域中心）' },
      label: { type: 'text', max: 10, desc: '高亮区域上的大字（如「秦」）' },
      pins: { type: 'array', desc: '标注地点：["长安","洛阳"] 或 [{name, lon, lat}]' },
      route: { type: 'array', desc: '路线：["长安","敦煌","撒马尔罕"]（按顺序画出，带行进亮点）' },
      provinces: { type: 'boolean', default: true, desc: '中国范围画省界（需要 china 数据包）' },
      style: { type: 'enum', options: ['auto', 'flat', 'satellite', 'paper'], default: 'auto', desc: 'auto：暗色主题用卫星地形，浅色用纸面平涂' },
      zoom: { type: 'number', default: 1.08, min: 1, max: 1.6, desc: '停留时镜头推近到多少倍' }
    },
    example: { type: 'map', scope: 'china', highlight: ['陕西', '甘肃', '河南', '山西', '河北', '山东'], label: '秦', capital: '咸阳', route: ['咸阳', '洛阳'] },
    async build(ctx, p) {
      await loadScripts(['kb-mg://lib/d3/dist/d3.min.js', 'kb-mg://lib/topojson/dist/topojson-client.min.js', 'kb-mg://lib/topojson-server/dist/topojson-server.min.js', 'kb-mg://lib/mg/kit/geo.js'])
      const G = window.MGKit && window.MGKit.geo
      if (!G) throw new Error('地图工具包没加载上')
      // 不是满屏的地图四边羽化，融进纸面 / 暗场，不留一块硬边矩形
      const fullBleed = ctx.slot && ctx.slot.rect && ctx.slot.rect.w >= ctx.W * 0.98 && ctx.slot.rect.h >= ctx.H * 0.98
      const R = rootOf(ctx, 'mgs-map', { overflow: 'hidden' })
      const W = Math.round(R.w)
      const H = Math.round(R.inFlow ? ctx.H * 0.45 : R.h)
      if (R.inFlow) R.el.style.height = H + 'px'
      if (fullBleed) {
        const m = 'radial-gradient(ellipse 88% 88% at 50% 50%, #000 70%, transparent 100%)'
        U.css(R.el, { webkitMaskImage: m, maskImage: m })
      } else {
        // 四条边各自渐隐（两道线性渐变取交集）：边上完全透明，中间整块不透明 —— 椭圆遮罩在边上还剩七成不透明，硬边还在
        const f = Math.round(Math.max(24, Math.min(W, H) * 0.14))
        const lin = (dir) => `linear-gradient(${dir}, transparent 0px, #000 ${f}px, #000 calc(100% - ${f}px), transparent 100%)`
        const m = `${lin('to right')}, ${lin('to bottom')}`
        U.css(R.el, { webkitMaskImage: m, maskImage: m, maskComposite: 'intersect' })
      }
      const id = nid('map')
      const svg = U.svg('svg', { id, width: W, height: H, viewBox: `0 0 ${W} ${H}` }, R.el)
      U.css(svg, { position: 'absolute', left: 0, top: 0, overflow: 'hidden' })
      const dark = !!ctx.theme.dark
      const style = p.style === 'auto' ? (dark ? 'satellite' : 'paper') : p.style
      const hasChina = typeof G.has === 'function' ? G.has('china') : false
      const scope = p.scope || 'china'
      const world = await G.world(Math.max(W, H) > 1400 ? '50m' : '110m')
      let china = null
      if (scope === 'china' && hasChina) china = await G.china()
      const box = REGIONS[scope]
      const view = box ? G.rewind({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [[[box[0][0], box[0][1]], [box[0][0], box[1][1]], [box[1][0], box[1][1]], [box[1][0], box[0][1]], [box[0][0], box[0][1]]]] } }) : null
      const pad = Math.round(Math.min(W, H) * 0.05)
      const m = G.map('#' + id, { projection: scope === 'world' ? 'equalEarth' : 'mercator', fit: scope === 'china' && china ? china.outline : view || world.land, extent: [[pad, pad], [W - pad, H - pad]] })
      if (style === 'satellite') {
        try {
          await m.raster('kb-mg://lib/mg/assets/earth/earth-day.jpg', { filter: 'grayscale(1) sepia(.75) brightness(.48) contrast(1.25)' })
        } catch (err) {
          ctx.info('卫星底图没加载上，改用平涂')
        }
      }
      const landFill = style === 'satellite' ? 'rgba(0,0,0,0)' : style === 'paper' ? 'color-mix(in srgb, var(--fg) 9%, transparent)' : 'color-mix(in srgb, var(--fg) 14%, transparent)'
      const edge = 'color-mix(in srgb, var(--fg) 38%, transparent)'
      const base = []
      if (world.standard && world.countries) base.push(...m.features(world.countries, { fill: landFill, stroke: edge, 'stroke-width': 1 }, 'base'))
      else base.push(...m.features([world.land], { fill: landFill, stroke: edge, 'stroke-width': 1.2 }, 'base'))
      if (china && p.provinces !== false) base.push(...m.features(china.provinces, { fill: 'none', stroke: 'color-mix(in srgb, var(--fg) 22%, transparent)', 'stroke-width': 0.8 }, 'prov'))
      if (world.southSea) base.push(...m.features(Array.isArray(world.southSea) ? world.southSea : [world.southSea], { fill: 'none', stroke: edge, 'stroke-width': 1.2 }, 'south'))
      // 高亮
      let hl = null
      let hlCenter = null
      const names = (p.highlight || []).map(String).filter(Boolean)
      if (names.length) {
        let feats = []
        if (scope === 'china') {
          if (!china) ctx.warn('要高亮中国的省份，需要先装「中国行政区划」数据包', 'mg_data action=install pack=china（征得用户同意）；没装时只画海陆轮廓')
          else feats = names.map((n) => G.province(n)).filter(Boolean)
        } else feats = names.map((n) => G.country(n)).filter(Boolean)
        if (feats.length < names.length && (scope !== 'china' || china)) ctx.warn(`有 ${names.length - feats.length} 个高亮地名没找到：${names.join('、')}`, '省名写「陕西」这种，国家写中文名或英文名')
        if (feats.length) {
          const shape = feats.length > 1 && G.merge ? G.merge(feats) : feats[0]
          try {
            hl = m.highlight(shape, { fill: 'var(--accent)', 'fill-opacity': 0.42, stroke: 'var(--accent)', 'stroke-width': 2.4, 'stroke-linejoin': 'round' })
            hlCenter = G.labelPoint ? G.labelPoint(shape) : null
          } catch (err) {
            ctx.warn('这个区域按地图规范不能单独高亮：' + (err && err.message ? err.message : ''), '装 china 数据包后再高亮')
          }
        }
      }
      const capital = p.capital ? coordOf(p.capital, ctx) : null
      let hlLabel = null
      if (hl && p.label && hlCenter) {
        const size = Math.round(Math.min(W, H) * 0.12)
        const text = ctx.plain(p.label)
        // 大字别压住地点名：按「默认 → 下方 → 上方 → 更远」试位置，和地点（点 + 上方的名字）不相交的第一个
        let dy = -18
        const c0 = m.xy(hlCenter)
        if (c0) {
          const bw = size * Math.max(1, text.length) * 1.05
          const obstacles = [...(p.pins || []), ...(p.route || [])]
            .map((x) => ({ c: coordOf(x, ctx), name: nameOf(x) }))
            .filter((s) => s.c)
            .map((s) => ({ q: m.xy(s.c), w: Math.max(ctx.u * 3, String(s.name || '').length * ctx.u * 3) }))
            .filter((o) => o.q)
          const hit = (d) => {
            const y0 = c0[1] + d - size * 0.9
            const y1 = c0[1] + d + size * 0.15
            if (y0 < 0 || y1 > H) return true
            return obstacles.some(({ q, w }) => Math.abs(q[0] - c0[0]) < (bw + w) / 2 + ctx.u && q[1] + ctx.u > y0 && q[1] - ctx.u * 5.5 < y1)
          }
          dy = [-18, size * 1.05, -size * 1.15, size * 1.7, -size * 1.8].find((d) => !hit(d)) ?? -18
        }
        hlLabel = m.label(hlCenter, text, { size, fill: 'var(--fg)', halo: true, dy })
      }
      // 地点
      const pins = []
      for (const it of p.pins || []) {
        const c = coordOf(it, ctx)
        if (!c) continue
        const mark = m.marker(c, { r: Math.max(6, ctx.u * 0.7), fill: 'var(--accent)', ring: true })
        const lab = m.label(c, nameOf(it), { size: Math.round(U.clamp(ctx.u * 3, 20, 44)), fill: 'var(--fg)', dy: -ctx.u * 2.2, halo: true })
        pins.push({ mark, lab })
      }
      // 路线
      let route = null
      const stops = (p.route || []).map((x) => ({ c: coordOf(x, ctx), name: nameOf(x) })).filter((s) => s.c)
      if (stops.length >= 2) {
        const r = m.route(stops.map((s) => s.c), { fill: 'none', stroke: 'var(--accent)', 'stroke-width': Math.max(4, ctx.u * 0.55), 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })
        const headR = Math.max(7, ctx.u * 0.9)
        const head = U.svg('circle', { r: headR, style: 'fill:var(--accent);stroke:var(--bg);stroke-width:3' }, svg)
        const glow = U.svg('circle', { r: headR * 2.4, style: 'fill:var(--accent);opacity:.25' }, svg)
        const stopMarks = stops.map((s) => {
          const mark = m.marker(s.c, { r: Math.max(5, ctx.u * 0.55), fill: 'var(--bg)', ring: false })
          const lab = m.label(s.c, s.name, { size: Math.round(U.clamp(ctx.u * 2.6, 18, 40)), fill: 'var(--fg)', dy: -ctx.u * 2, halo: true })
          return { mark, lab }
        })
        route = { r, head, glow, stopMarks }
      }
      if (!hl && !pins.length && !route && names.length === 0) ctx.info('地图没有高亮 / 地点 / 路线：只是一张底图')
      const all = { base, hl, hlLabel, pins, route, capital, hlCenter }
      return {
        enterDur: 2,
        enter(tl, at) {
          tl.fromTo(svg, { opacity: 0 }, { opacity: 1, duration: 0.7, ease: 'power1.out' }, at)
          ctx.sfx('map', at + 0.1)
          let t = at + 0.5
          if (all.hl) {
            if (m.reveal) m.reveal(tl, all.hl, { from: all.capital || all.hlCenter || undefined, at: t, duration: 1.4 })
            else tl.fromTo(all.hl, { opacity: 0 }, { opacity: 1, duration: 1 }, t)
            if (all.hlLabel) tl.fromTo(all.hlLabel, { opacity: 0, scale: 0.7 }, { opacity: 1, scale: 1, duration: 0.6, ease: 'back.out(2)', transformOrigin: '50% 50%' }, t + 0.9)
            ctx.sfx('reveal', t + 0.2)
            t += 1.2
          }
          all.pins.forEach((pn, i) => {
            tl.fromTo([pn.mark, pn.lab], { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 0.45, ease: 'back.out(2.4)', transformOrigin: '50% 50%' }, t + i * 0.25)
            ctx.sfx('pop', t + i * 0.25)
          })
          if (all.pins.length) t += all.pins.length * 0.25 + 0.2
          if (all.route) {
            const { r, head, glow, stopMarks } = all.route
            const L = r.length || (r.el.getTotalLength ? r.el.getTotalLength() : 1000)
            r.el.style.strokeDasharray = `${L} ${L}`
            r.el.style.strokeDashoffset = String(L)
            const d = Math.max(1.4, Math.min(ctx.shot.dur * 0.5, 1.2 + stopMarks.length * 0.5))
            const P = { p: 0 }
            const n = stopMarks.length
            const shown = new Set()
            const place = () => {
              r.el.style.strokeDashoffset = String(L * (1 - P.p))
              const q = r.el.getPointAtLength(L * P.p)
              for (const c of [head, glow]) {
                c.setAttribute('cx', q.x.toFixed(1))
                c.setAttribute('cy', q.y.toFixed(1))
              }
            }
            tl.fromTo([head, glow], { opacity: 0 }, { opacity: 1, duration: 0.2 }, t)
            tl.fromTo(P, { p: 0 }, { p: 1, duration: d, ease: 'power1.inOut', onUpdate: place, onStart: place }, t)
            stopMarks.forEach((sm, i) => {
              const ti = t + d * (n > 1 ? i / (n - 1) : 0)
              tl.fromTo([sm.mark, sm.lab], { opacity: 0, scale: 0.5 }, { opacity: 1, scale: 1, duration: 0.4, ease: 'back.out(2.2)', transformOrigin: '50% 50%' }, ti)
              ctx.sfx('tick', ti)
              shown.add(i)
            })
            ctx.sfx('draw', t)
            t += d
          }
          return t
        },
        hold(tl, from, to) {
          if (m.zoom && p.zoom > 1.001) m.zoom(tl, p.zoom, { at: from, duration: Math.max(0.5, to - from), around: all.capital || all.hlCenter || undefined })
          if (all.route) tl.fromTo(all.route.glow, { attr: { r: Math.max(7, ctx.u * 0.9) * 2 } }, { attr: { r: Math.max(7, ctx.u * 0.9) * 3.2 }, duration: 0.9, ease: 'sine.inOut', yoyo: true, repeat: Math.max(1, Math.floor((to - from) / 0.9)) }, from)
        }
      }
    }
  })

  S.fx = S.fx || {}
  S.fx.places = PLACES
  S.fx.iconName = iconName
  S.fx.loadScripts = loadScripts
})()
