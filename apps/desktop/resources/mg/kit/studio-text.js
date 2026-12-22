/* studio-text.js —— MGStudio 文字组件（在核心 kicker / title / subtitle / text / list 之外）：
 * quote 引言、chapter 章节卡、keyword 金句大字、callout 提示框、tags 标签组、end 片尾总结卡。
 * 约定见 STUDIO-CONTRACT.md。
 */
(function () {
  const S = window.MGStudio
  if (!S || S.parts['studio-text']) return
  S.part('studio-text')
  const U = S.util
  const mk = (...a) => U.mk(...a)
  const CN_NUM = ['零', '壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖', '拾']

  S.component('quote', {
    title: '引言 / 金句',
    role: 'text',
    promote: true,
    aliases: ['引言', '引用', '名言', '语录', 'quote', 'citation', 'saying'],
    desc: '一句引文 + 出处，前面一个巨大的引号；古文、名人名言、观点金句',
    props: {
      text: { type: 'text', required: true, max: 40, desc: '引文（可用 **重点**）' },
      source: { type: 'text', max: 20, desc: '出处 / 作者' },
      size: { type: 'enum', options: ['h1', 'h2', 'h3'], default: 'h2' }
    },
    example: { type: 'quote', text: '天下之势，**分久必合**，合久必分', source: '《三国演义》' },
    build(ctx, p) {
      const fs = ctx.size(p.size)
      const box = mk('div', 'mgs-quote', ctx.el, { position: 'relative', paddingTop: Math.round(fs * 0.7) })
      const mark = mk('div', 'mgs-quote-mark', box, { position: 'absolute', left: -fs * 0.08, top: -fs * 0.35, fontFamily: ctx.font('serif'), fontWeight: 900, fontSize: Math.round(fs * 2.4), lineHeight: 1, color: 'var(--accent)', opacity: 0.9 })
      mark.textContent = '“'
      const t = mk('div', 'mgs-quote-text', box, { fontFamily: ctx.font('serif'), fontWeight: 700, fontSize: fs, lineHeight: 1.3, color: 'var(--fg)', textWrap: 'balance', lineBreak: 'strict' })
      ctx.setRich(t, p.text)
      ctx.fit(t, { max: fs, min: Math.round(fs * 0.6), lines: 4, raw: p.text })
      let src = null
      if (p.source) {
        src = mk('div', 'mgs-quote-src', box, { marginTop: Math.round(fs * 0.45), display: 'flex', alignItems: 'center', gap: ctx.u, fontFamily: ctx.font('body'), fontSize: ctx.size('small'), color: 'var(--muted)', letterSpacing: '0.06em' })
        mk('span', '', src, { width: ctx.u * 3, height: 2, background: 'var(--muted)', display: 'inline-block' })
        ctx.setRich(mk('span', '', src), p.source)
      }
      return {
        enterDur: 1.2,
        enter(tl, at, o) {
          tl.fromTo(mark, { opacity: 0, scale: 0.4, y: fs * 0.3 }, { opacity: 0.9, scale: 1, y: 0, duration: 0.6, ease: 'back.out(2)', transformOrigin: '20% 80%' }, at)
          const end = ctx.enter(tl, t, ctx.theme.enter.quote || 'blur-in', at + 0.15, { dur: o.dur })
          if (src) tl.fromTo(src, { opacity: 0, x: -ctx.u * 2 }, { opacity: 1, x: 0, duration: 0.5, ease: 'power3.out' }, end - 0.1)
          return Math.max(end, at + 0.9)
        }
      }
    }
  })

  S.component('chapter', {
    title: '章节卡',
    role: 'full',
    hero: true,
    aliases: ['章节', '章节卡', '篇章', '第几章', 'chapter', 'section', 'part', '分集'],
    desc: '章节开场：巨大的序号（壹 / 01 / 第一章）+ 章节标题 + 副题，序号做成大底纹；配重音',
    props: {
      num: { type: 'string', desc: '序号：数字（1）会按主题写成「壹」或「01」；也可以直接写「第一章」' },
      title: { type: 'text', required: true, max: 16 },
      sub: { type: 'text', max: 28, desc: '副题' },
      numStyle: { type: 'enum', options: ['auto', 'cn', 'digit', 'raw'], default: 'auto', desc: 'cn = 壹贰叁；digit = 01 02；raw = 原样' }
    },
    example: { type: 'chapter', num: 3, title: '科举取士', sub: '一场考试，改变一千三百年' },
    build(ctx, p) {
      const n = parseInt(p.num, 10)
      const style = p.numStyle === 'auto' ? (/paper|night|nature/.test(ctx.theme.name) ? 'cn' : 'digit') : p.numStyle
      const numText = !p.num ? '' : style === 'raw' || !Number.isFinite(n) ? String(p.num) : style === 'cn' ? (n <= 10 ? CN_NUM[n] : String(n)) : String(n).padStart(2, '0')
      const P = ctx.orient === 'portrait'
      const box = mk('div', 'mgs-chapter', ctx.el, { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: P ? 'center' : 'flex-start', textAlign: P ? 'center' : 'left' })
      const b = ctx.box()
      const nfs = Math.round(Math.min(b.h * 0.72, (b.w * 0.55) / Math.max(1, Array.from(numText).length * (style === 'digit' ? 0.62 : 1))))
      const big = mk('div', 'mgs-chapter-num', box, { position: 'absolute', [P ? 'top' : 'right']: P ? b.h * 0.02 : -nfs * 0.04, top: P ? b.h * 0.04 : b.h * 0.5 - nfs * 0.56, fontFamily: ctx.font('display'), fontWeight: ctx.weight('display'), fontSize: nfs, lineHeight: 1.1, color: 'var(--accent)', opacity: 0.16, whiteSpace: 'nowrap' })
      if (P) U.css(big, { left: 0, right: 0, textAlign: 'center' })
      big.textContent = numText
      const tag = mk('div', 'mgs-chapter-tag', box, { display: 'flex', alignItems: 'center', gap: ctx.u * 1.2, fontFamily: ctx.font('body'), fontWeight: 700, fontSize: ctx.size('label'), letterSpacing: '0.3em', color: 'var(--accent)', marginBottom: ctx.u * 2 })
      mk('span', '', tag, { width: ctx.u * 5, height: Math.max(3, ctx.u * 0.3), background: 'var(--accent)', display: 'inline-block' })
      mk('span', '', tag).textContent = style === 'cn' ? `第${numText}章` : numText ? `CHAPTER ${numText}` : 'CHAPTER'
      const t = mk('div', 'mgs-title mgs-chapter-title', box, { fontFamily: ctx.font('display'), fontWeight: ctx.weight('display'), fontSize: ctx.size('hero'), color: 'var(--fg)', position: 'relative' })
      ctx.setRich(t, p.title)
      ctx.fit(t, { max: ctx.size('hero'), min: ctx.size('h2'), lines: 2, width: b.w * (P ? 0.95 : 0.7), raw: p.title })
      let sub = null
      if (p.sub) {
        sub = mk('div', 'mgs-chapter-sub', box, { marginTop: ctx.u * 2.2, fontFamily: ctx.font('title'), fontSize: ctx.size('h3'), color: 'var(--muted)', letterSpacing: '0.08em', position: 'relative' })
        ctx.setRich(sub, p.sub)
      }
      return {
        hero: true,
        enterDur: 1.3,
        enter(tl, at, o) {
          tl.fromTo(big, { opacity: 0, scale: 1.25, x: P ? 0 : ctx.u * 6 }, { opacity: 0.16, scale: 1, x: 0, duration: 1.2, ease: 'expo.out', transformOrigin: '50% 50%' }, at)
          tl.fromTo(tag.firstChild, { scaleX: 0 }, { scaleX: 1, duration: 0.5, ease: 'expo.out', transformOrigin: '0% 50%' }, at + 0.1)
          tl.fromTo(tag.lastChild, { opacity: 0, x: -ctx.u * 2 }, { opacity: 1, x: 0, duration: 0.45, ease: 'power3.out' }, at + 0.2)
          const end = ctx.enter(tl, t, ctx.theme.enter.title || 'mask-up', at + 0.3, { dur: o.dur })
          if (sub) tl.fromTo(sub, { opacity: 0, y: ctx.u * 2 }, { opacity: 1, y: 0, duration: 0.55, ease: 'power3.out' }, end - 0.2)
          ctx.sfx('chapter', at + 0.1)
          return end + 0.3
        },
        hold(tl, from, to) {
          tl.fromTo(big, { y: 0 }, { y: -ctx.u * 1.5, duration: to - from, ease: 'none' }, from)
        }
      }
    }
  })

  S.component('keyword', {
    title: '金句大字',
    role: 'text',
    hero: true,
    aliases: ['关键词', '金句', '大字', '重点词', 'punchline', 'keyword', 'bigword', 'impact-text'],
    desc: '一个词 / 短句占满画面，后面两层淡淡的回声重影；用在结论、反转、情绪爆点',
    props: {
      text: { type: 'text', required: true, max: 10 },
      echo: { type: 'boolean', default: true, desc: '后面的重影' },
      color: { type: 'color' }
    },
    example: { type: 'keyword', text: '寒门出贵子' },
    build(ctx, p) {
      const plain = ctx.plain(p.text)
      const n = Math.max(1, Array.from(plain).length)
      const w = ctx.slot ? ctx.slot.rect.w : ctx.W
      const fs = Math.round(Math.min(ctx.size('hero') * 1.45, (w * 0.92) / n))
      const box = mk('div', 'mgs-keyword', ctx.el, { position: 'relative' })
      const echoes = []
      if (p.echo)
        for (let k = 2; k >= 1; k--) {
          const e = mk('div', 'mgs-keyword-echo', box, { position: 'absolute', left: 0, top: 0, fontFamily: ctx.font('display'), fontWeight: ctx.weight('display'), fontSize: fs, lineHeight: 1.05, whiteSpace: 'nowrap', color: 'transparent', WebkitTextStroke: `${Math.max(1.5, fs * 0.012)}px color-mix(in srgb, var(--accent) ${k === 1 ? 45 : 25}%, transparent)` })
          e.textContent = plain
          echoes.push({ e, k })
        }
      const t = mk('div', 'mgs-keyword-text', box, { position: 'relative', fontFamily: ctx.font('display'), fontWeight: ctx.weight('display'), fontSize: fs, lineHeight: 1.05, whiteSpace: 'nowrap', color: p.color ? ctx.color(p.color) : 'var(--fg)' })
      ctx.setRich(t, p.text)
      ctx.fit(t, { max: fs, min: Math.round(fs * 0.5), lines: 1, width: w })
      echoes.forEach(({ e }) => (e.style.fontSize = t.style.fontSize))
      return {
        hero: true,
        enterDur: 0.9,
        enter(tl, at) {
          tl.fromTo(t, { opacity: 0, scale: 1.35, filter: 'blur(10px)' }, { opacity: 1, scale: 1, filter: 'blur(0px)', duration: 0.42, ease: 'power4.in', transformOrigin: '50% 60%' }, at)
          tl.to(t, { keyframes: [{ scale: 1.04, duration: 0.07 }, { scale: 1, duration: 0.3, ease: 'back.out(3)' }] }, at + 0.42)
          echoes.forEach(({ e, k }) => tl.fromTo(e, { opacity: 0, x: 0, y: 0 }, { opacity: 1, x: ctx.u * 1.1 * k, y: ctx.u * 1.1 * k, duration: 0.5, ease: 'power3.out' }, at + 0.45 + k * 0.05))
          ctx.sfx('title', at + 0.42)
          return at + 0.9
        },
        hold(tl, from, to) {
          echoes.forEach(({ e, k }) => tl.to(e, { x: ctx.u * 1.6 * k, y: ctx.u * 1.6 * k, duration: to - from, ease: 'sine.inOut' }, from))
        }
      }
    }
  })

  S.component('callout', {
    title: '提示框',
    role: 'text',
    aliases: ['提示', '注意', '冷知识', '小贴士', '备注', 'callout', 'note', 'tip', 'fact', 'box'],
    desc: '带标签的提示框（「冷知识」「注意」「划重点」），左侧色条 + 浅底',
    props: {
      label: { type: 'text', default: '冷知识', max: 6 },
      text: { type: 'text', required: true, max: 50 },
      icon: { type: 'icon', desc: '可选图标（Tabler 名或中文）' }
    },
    example: { type: 'callout', label: '冷知识', text: '「状元」这个称呼，唐代才出现' },
    async build(ctx, p) {
      const fs = ctx.size('body')
      const box = mk('div', 'mgs-callout', ctx.el, { display: 'flex', gap: Math.round(fs * 0.6), alignItems: 'flex-start', padding: `${Math.round(fs * 0.7)}px ${Math.round(fs * 0.9)}px`, background: 'color-mix(in srgb, var(--accent) 10%, var(--surface))', border: '2px solid color-mix(in srgb, var(--accent) 45%, transparent)', borderRadius: 'calc(var(--radius) * 1.4)', maxWidth: '100%', boxShadow: 'var(--shadow-hard, none)' })
      let ic = null
      if (p.icon && S.fx && S.fx.iconName) {
        ic = await ctx.icon(S.fx.iconName(p.icon))
        if (ic) {
          U.css(ic, { width: fs * 1.6, height: fs * 1.6, flex: 'none', color: 'var(--accent)' })
          ic.setAttribute('stroke', 'currentColor')
          box.appendChild(ic)
        }
      }
      const col = mk('div', '', box, { display: 'flex', flexDirection: 'column', gap: Math.round(fs * 0.3), minWidth: 0 })
      const lab = mk('div', '', col, { fontFamily: ctx.font('title'), fontWeight: 900, fontSize: ctx.size('small'), letterSpacing: '0.18em', color: 'var(--accent)' })
      ctx.setRich(lab, p.label || '提示')
      const t = mk('div', 'mgs-text', col, { fontFamily: ctx.font('body'), fontSize: fs, color: 'var(--fg)', lineHeight: 1.45 })
      ctx.setRich(t, p.text)
      // 窄栏里长句别折成四五行：字号最多降两成，尽量三行内放下
      ctx.fit(t, { max: fs, min: Math.round(fs * 0.8), lines: 3, raw: p.text, warn: false, width: col.clientWidth || undefined })
      return {
        enterDur: 0.8,
        enter(tl, at, o) {
          tl.fromTo(box, { opacity: 0, x: -ctx.u * 3, clipPath: 'inset(0% 100% 0% 0%)' }, { opacity: 1, x: 0, clipPath: 'inset(0% 0% 0% 0%)', duration: o.dur, ease: 'power3.out' }, at)
          tl.set(box, { clipPath: 'none' }, at + o.dur)
          if (ic) ctx.draw(tl, ic, at + 0.2, { dur: 0.6, sound: false })
          ctx.sfx('pop', at + 0.1)
          return ctx.marks(tl, t, at + o.dur)
        },
        marks: false
      }
    }
  })

  S.component('tags', {
    title: '标签组',
    role: 'text',
    aliases: ['标签', '关键词组', 'chips', 'tags', 'pills', '话题'],
    desc: '一排小标签（关键词 / 分类 / 特点），一个个弹出',
    props: { items: { type: 'list', required: true, desc: '2–6 个短词' }, highlight: { type: 'number', desc: '强调第几个（从 0 数）' } },
    example: { type: 'tags', items: ['书同文', '车同轨', '统一货币', '统一度量衡'], highlight: 0 },
    build(ctx, p) {
      const fs = ctx.size('body')
      const row = mk('div', 'mgs-tags', ctx.el, { display: 'flex', flexWrap: 'wrap', gap: Math.round(fs * 0.45), justifyContent: ctx.slot && ctx.slot.align === 'center' ? 'center' : 'flex-start' })
      const chips = (p.items || []).slice(0, 8).map((x, i) => {
        const on = p.highlight === i
        const c = mk('div', 'mgs-tag', row, { fontFamily: ctx.font('title'), fontWeight: 700, fontSize: fs, padding: `${Math.round(fs * 0.25)}px ${Math.round(fs * 0.7)}px`, borderRadius: 999, background: on ? 'var(--accent)' : 'var(--surface)', color: on ? 'var(--bg)' : 'var(--fg)', border: `2px solid ${on ? 'var(--accent)' : 'var(--border)'}`, whiteSpace: 'nowrap', boxShadow: 'var(--shadow-hard, none)' })
        ctx.setRich(c, String(x))
        return c
      })
      return {
        enterDur: 0.4 + chips.length * 0.12,
        enter(tl, at) {
          chips.forEach((c, i) => {
            tl.fromTo(c, { opacity: 0, scale: 0.4, y: fs * 0.4 }, { opacity: 1, scale: 1, y: 0, duration: 0.45, ease: ctx.ease('pop'), transformOrigin: '50% 60%' }, at + i * 0.12)
            ctx.sfx('tick', at + i * 0.12)
          })
          return at + (chips.length - 1) * 0.12 + 0.45
        }
      }
    }
  })

  S.component('end', {
    title: '片尾总结卡',
    role: 'full',
    hero: true,
    aliases: ['片尾', '总结', '结尾', '收尾', 'summary', 'outro', 'ending', 'takeaways', '结论'],
    desc: '片尾：一句大结论 + 2–4 条要点 + 一行落款 / 引导（关注、下期预告）',
    props: {
      title: { type: 'text', required: true, max: 18 },
      points: { type: 'list', desc: '2–4 条要点' },
      sign: { type: 'text', max: 24, desc: '最后一行（下期预告 / 关注）' }
    },
    example: { type: 'end', title: '制度，比疆域更长久', points: ['郡县制', '科举制', '三省六部'], sign: '下期：大运河' },
    build(ctx, p) {
      const P = ctx.orient === 'portrait'
      const box = mk('div', 'mgs-end', ctx.el, { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', textAlign: 'center', gap: ctx.u * 3 })
      const t = mk('div', 'mgs-title', box, { fontFamily: ctx.font('display'), fontWeight: ctx.weight('display'), fontSize: ctx.size('h1'), color: 'var(--fg)' })
      ctx.setRich(t, p.title)
      ctx.fit(t, { max: ctx.size('h1'), min: ctx.size('h3'), lines: 2, raw: p.title })
      const rule = mk('div', '', box, { width: ctx.u * 12, height: Math.max(3, ctx.u * 0.35), background: 'var(--accent)' })
      const list = mk('div', '', box, { display: 'flex', flexDirection: P ? 'column' : 'row', gap: P ? ctx.u * 1.6 : ctx.u * 3, alignItems: 'center' })
      const pts = (p.points || []).slice(0, 4).map((x, i) => {
        const it = mk('div', '', list, { display: 'flex', alignItems: 'center', gap: ctx.u, fontFamily: ctx.font('title'), fontWeight: 700, fontSize: ctx.size('h3'), color: 'var(--fg)' })
        mk('span', '', it, { fontFamily: ctx.font('mono'), fontSize: ctx.size('small'), color: 'var(--accent)', fontWeight: 700 }).textContent = String(i + 1).padStart(2, '0')
        ctx.setRich(mk('span', '', it), String(x))
        return it
      })
      let sign = null
      if (p.sign) {
        sign = mk('div', '', box, { marginTop: ctx.u * 2, fontFamily: ctx.font('body'), fontSize: ctx.size('small'), color: 'var(--muted)', letterSpacing: '0.12em' })
        ctx.setRich(sign, p.sign)
      }
      return {
        hero: true,
        enterDur: 1.6,
        enter(tl, at, o) {
          const e1 = ctx.enter(tl, t, ctx.theme.enter.title || 'mask-up', at, { dur: o.dur })
          tl.fromTo(rule, { scaleX: 0 }, { scaleX: 1, duration: 0.6, ease: 'expo.out', transformOrigin: '50% 50%' }, e1 - 0.2)
          pts.forEach((it, i) => {
            tl.fromTo(it, { opacity: 0, y: ctx.u * 2 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power3.out' }, e1 + i * 0.18)
            ctx.sfx('tick', e1 + i * 0.18)
          })
          const e2 = e1 + pts.length * 0.18 + 0.3
          if (sign) tl.fromTo(sign, { opacity: 0 }, { opacity: 1, duration: 0.5 }, e2)
          ctx.sfx('success', e2)
          return e2 + 0.4
        }
      }
    }
  })
})()
