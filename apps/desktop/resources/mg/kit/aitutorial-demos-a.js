/**
 * aitutorial 讲解动画（一）：文字和结构类 —— title 片头卡、chapter 章节卡、concept 概念卡、quote 金句、stat 大数字、
 * bullets 要点、checklist 清单、tip 提示 / 注意、faq 问答、keys 快捷键、outro 片尾、compare 对比。
 * 每个 build(el, p, ctx) 建好 DOM，返回 { update(lt, d) }（lt = 镜头里第几秒，d = 这一镜多长）。
 */
import { clamp01, cueTimes, easeOut, easeOutBack, esc, fx, icon, lerp, mk, pop, rise, seg, slideX, typed } from './aitutorial-util.js'

export const CSS_A = `
.at-title{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.at-title-kick{font:700 2.6rem/1 'ATInter','ATSans';letter-spacing:.32em;color:var(--accent);text-transform:uppercase;margin-bottom:2.6rem}
.at-title-h{font:900 9.4rem/1.14 'ATInter','ATSans';letter-spacing:-.01em;white-space:pre-line;color:var(--text);text-shadow:var(--title-shadow)}
.at-title-line{height:.5rem;width:22rem;margin:3rem auto 2.4rem;border-radius:1rem;background:linear-gradient(90deg,var(--accent),var(--accent2));transform-origin:left center}
.at-title-sub{font:500 3.4rem/1.4 'ATSans';color:var(--muted)}
.at-title-tags{display:flex;gap:1.2rem;margin-top:3.2rem;justify-content:center}
.at-tag{font:600 2.6rem/1 'ATInter','ATSans';padding:1.2rem 2.2rem;border-radius:99rem;border:1px solid var(--line);background:var(--soft);color:var(--text)}
.at-light .at-tag{background:#fff;box-shadow:0 .6rem 1.6rem rgba(15,23,42,.06)}
.at-tag.on{background:var(--accent);border-color:transparent;color:#fff}

.at-chapter{position:absolute;inset:0;display:flex;align-items:center;gap:7rem;padding:0 6rem}
.at-chapter-num{position:relative;font:900 30rem/0.8 'ATInter';letter-spacing:-.04em;color:transparent;-webkit-text-stroke:.28rem var(--ghost)}
.at-chapter-num b{position:absolute;left:0;top:0;color:var(--accent);-webkit-text-stroke:0;clip-path:inset(0 100% 0 0)}
.at-chapter-r{flex:1;min-width:0}
.at-chapter-k{font:700 2.8rem/1 'ATInter','ATSans';color:var(--accent);letter-spacing:.2em;margin-bottom:2rem}
.at-chapter-t{font:900 8rem/1.08 'ATSans';color:var(--text)}
.at-chapter-items{margin-top:3.6rem;display:flex;flex-direction:column;gap:1.5rem}
.at-chapter-it{display:flex;align-items:center;gap:1.6rem;font:500 3.6rem/1.2 'ATSans';color:var(--muted)}
.at-chapter-it i{width:1.1rem;height:1.1rem;border-radius:50%;background:var(--accent);flex:none}
.at-chapter-steps{position:absolute;left:6rem;right:6rem;bottom:0;display:flex;gap:1rem}
.at-chapter-step{flex:1;height:.55rem;border-radius:1rem;background:var(--line);overflow:hidden}
.at-chapter-step i{display:block;height:100%;background:var(--accent);width:0}

.at-card{position:relative;border-radius:2.2rem;border:1px solid var(--line);background:var(--card);box-shadow:var(--card-shadow)}
.at-light .at-card{border-color:rgba(15,23,42,.07)}
.at-ico{display:inline-flex;align-items:center;justify-content:center;flex:none}
.at-ico svg{width:100%;height:100%;stroke:currentColor;fill:none;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.at-badge{width:9rem;height:9rem;border-radius:2.4rem;display:flex;align-items:center;justify-content:center;color:#fff;
  background:linear-gradient(135deg,var(--accent),var(--accent2));box-shadow:0 1.6rem 4rem color-mix(in srgb,var(--accent) 35%,transparent)}
.at-badge .at-ico{width:5rem;height:5rem}
.at-h{font:800 5.2rem/1.15 'ATInter','ATSans';color:var(--text)}
.at-sub{font:500 3rem/1.45 'ATSans';color:var(--muted)}
.at-mono{font-family:'ATMono','Consolas',monospace}

.at-concept{position:relative;width:120rem;max-width:100%}
.at-concept .at-card{padding:5.6rem 6.4rem;display:flex;gap:5rem;align-items:flex-start}
.at-concept-term{font:900 7.6rem/1 'ATSans','ATInter';color:var(--text)}
.at-concept-en{font:600 3rem/1 'ATMono';color:var(--accent);margin-top:1.6rem;letter-spacing:.02em}
.at-concept-rule{height:1px;background:var(--line);margin:3.2rem 0}
.at-concept-text{font:500 4rem/1.55 'ATSans';color:var(--text)}
.at-concept-text em{font-style:normal;color:var(--accent)}
.at-chip-code{margin-top:3.2rem;display:inline-flex;align-items:center;gap:1.2rem;font:500 3rem/1 'ATMono';padding:1.4rem 2rem;border-radius:1.2rem;
  background:var(--chip-bg);border:1px solid var(--line);color:var(--chip-text)}
.at-chip-code .at-ico{width:2.6rem;height:2.6rem;color:var(--accent)}
.at-caret{display:inline-block;width:.18em;height:1em;background:var(--accent);vertical-align:-.12em;margin-left:.06em}

.at-quote{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.at-quote-mark{font:900 16rem/0.6 'ATInter';color:var(--accent);opacity:.9;height:7rem}
.at-quote-t{font:900 8.8rem/1.2 'ATSans';color:var(--text);max-width:130rem}
.at-quote-t span{display:inline-block}
.at-quote-sub{font:500 3.6rem/1 'ATSans';color:var(--muted);margin-top:3.4rem}
.at-quote-hl{position:relative}
.at-quote-hl::after{content:'';position:absolute;left:-.1em;right:-.1em;bottom:.08em;height:.28em;background:var(--accent);opacity:.35;z-index:-1;transform-origin:left;transform:scaleX(var(--k,0))}

.at-stat{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.at-stat-v{font:900 20rem/1 'ATInter';letter-spacing:-.03em;background:linear-gradient(180deg,var(--stat-a),var(--stat-b));-webkit-background-clip:text;background-clip:text;color:transparent;font-variant-numeric:tabular-nums}
.at-stat-v small{font-size:.45em;-webkit-text-fill-color:var(--accent)}
.at-stat-l{font:800 4.4rem/1 'ATSans';color:var(--text);margin-top:2rem}
.at-stat-s{font:500 3.4rem/1.4 'ATSans';color:var(--muted);margin-top:1.8rem}
.at-stat-chips{display:flex;gap:1.2rem;margin-top:3rem}

.at-bullets{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;padding:0 8rem}
.at-bullets-h{margin-bottom:4.4rem}
.at-bullets-list{display:grid;grid-template-columns:repeat(var(--cols,1),1fr);gap:2.2rem 3rem}
.at-bullet{display:flex;align-items:center;gap:2.6rem;padding:2.6rem 3rem}
.at-bullet .at-n{font:800 3rem/1 'ATInter';color:var(--accent);width:4rem}
.at-bullet .at-ico{width:5.4rem;height:5.4rem;padding:1.2rem;border-radius:1.6rem;background:color-mix(in srgb,var(--accent) 16%,transparent);color:var(--accent)}
.at-bullet-t{font:700 4.2rem/1.25 'ATSans';color:var(--text)}
.at-bullet.on{border-color:color-mix(in srgb,var(--accent) 70%,transparent);box-shadow:0 0 0 1px color-mix(in srgb,var(--accent) 50%,transparent),0 3rem 8rem var(--shadow)}

.at-check{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;padding:0 10rem}
.at-check-list{display:flex;flex-direction:column;gap:2rem;margin-top:4rem}
.at-check-it{display:flex;align-items:center;gap:2.4rem;padding:2.4rem 3rem}
.at-box{width:4.8rem;height:4.8rem;border-radius:1.2rem;border:.28rem solid var(--dim);display:flex;align-items:center;justify-content:center;flex:none;color:#fff}
.at-box .at-ico{width:3.4rem;height:3.4rem}
.at-box .at-ico svg{stroke-width:3}
.at-check-it.done .at-box{background:var(--green);border-color:var(--green)}
.at-check-t{font:700 4rem/1.3 'ATSans';color:var(--text)}
.at-check-t code{font:600 .82em 'ATMono';color:var(--accent);margin-left:.6em}

.at-tip{position:relative;width:124rem;max-width:100%}
.at-tip .at-card{padding:5.2rem 6rem;display:flex;gap:4.4rem;align-items:center;border-left:.9rem solid var(--tone)}
.at-tip-ico{width:12rem;height:12rem;border-radius:50%;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--tone) 18%,transparent);color:var(--tone);flex:none}
.at-tip-ico .at-ico{width:6.4rem;height:6.4rem}
.at-tip-k{font:800 2.8rem/1 'ATInter','ATSans';letter-spacing:.18em;color:var(--tone);margin-bottom:1.8rem}
.at-tip-t{font:800 5.6rem/1.2 'ATSans';color:var(--text)}
.at-tip-x{font:500 3.8rem/1.55 'ATSans';color:var(--muted);margin-top:1.8rem}

.at-faq{position:absolute;inset:0;display:flex;align-items:center;gap:6rem;padding:0 6rem}
.at-faq-q{width:58rem;flex:none}
.at-faq-qk{font:900 16rem/0.8 'ATInter';color:var(--accent)}
.at-faq-qt{font:900 6.4rem/1.2 'ATSans';color:var(--text);margin-top:2.4rem}
.at-faq-a{flex:1;display:flex;flex-direction:column;gap:2rem}
.at-faq-it{display:flex;gap:2.4rem;align-items:center;padding:2.6rem 3rem}
.at-faq-it b{font:800 2.6rem/1 'ATInter';color:#fff;width:5rem;height:5rem;border-radius:50%;background:var(--accent);display:flex;align-items:center;justify-content:center;flex:none}
.at-faq-it span{font:600 3.8rem/1.35 'ATSans';color:var(--text)}
.at-faq-it code{font:600 .9em 'ATMono';color:var(--green)}

.at-keys{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5rem}
.at-keys-row{display:flex;align-items:center;gap:2.4rem}
.at-key{min-width:15rem;height:15rem;padding:0 3.2rem;border-radius:2.6rem;display:flex;align-items:center;justify-content:center;font:800 5rem/1 'ATInter';color:var(--text);
  background:linear-gradient(180deg,var(--key-top),var(--key-bot));border:1px solid var(--line);box-shadow:0 1.1rem 0 var(--key-edge),0 2.2rem 4rem var(--shadow)}
.at-key.down{box-shadow:0 .3rem 0 color-mix(in srgb,var(--accent) 55%,#000),0 1rem 2rem var(--shadow);background:linear-gradient(180deg,var(--accent),color-mix(in srgb,var(--accent) 60%,#000));color:#fff}
.at-keys-plus{font:700 5rem/1 'ATInter';color:var(--dim)}
.at-keys-t{font:700 4.2rem/1 'ATSans';color:var(--muted)}

.at-outro{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.at-outro-h{font:900 12rem/1 'ATSans';color:var(--text)}
.at-outro-s{font:600 3.4rem/1 'ATSans';color:var(--muted);margin-top:2.8rem;letter-spacing:.2em}
.at-outro-btns{display:flex;gap:2.4rem;margin-top:5rem}
.at-outro-btn{display:flex;align-items:center;gap:1.4rem;padding:2rem 3.4rem;border-radius:99rem;font:800 3rem/1 'ATSans';color:var(--text);background:var(--soft);border:1px solid var(--line)}
.at-light .at-outro-btn{background:#fff;box-shadow:0 1rem 2.6rem rgba(15,23,42,.08)}
.at-outro-btn .at-ico{width:3.6rem;height:3.6rem}
.at-outro-btn.on{background:var(--accent);border-color:transparent;color:#fff}
.at-outro-items{margin-top:4.4rem;display:flex;gap:4rem;font:500 3.2rem/1 'ATSans';color:var(--muted)}

.at-compare{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;padding:0 3rem}
.at-compare-h{text-align:center;margin-bottom:4.2rem}
.at-compare-row{display:flex;gap:6rem;align-items:stretch;position:relative}
.at-compare-col{flex:1;padding:4rem 4.4rem}
.at-compare-ch{display:flex;align-items:center;gap:1.6rem;font:800 4.2rem/1 'ATSans';margin-bottom:3rem}
.at-compare-ch .at-ico{width:5rem;height:5rem;border-radius:50%;padding:.9rem;color:#fff}
.at-compare-col.bad .at-compare-ch{color:var(--red)}
.at-compare-col.bad .at-compare-ch .at-ico{background:var(--red)}
.at-compare-col.good .at-compare-ch{color:var(--green)}
.at-compare-col.good .at-compare-ch .at-ico{background:var(--green)}
.at-compare-col.bad{filter:saturate(.75)}
.at-compare-col.good{border-color:color-mix(in srgb,var(--green) 45%,transparent)}
.at-compare-it{display:flex;align-items:center;gap:1.6rem;font:600 3.7rem/1.35 'ATSans';color:var(--text);padding:1.4rem 0;border-top:1px solid var(--line)}
.at-compare-it .at-ico{width:3.2rem;height:3.2rem}
.at-compare-col.bad .at-compare-it{color:var(--muted)}
.at-compare-col.bad .at-compare-it .at-ico{color:var(--red)}
.at-compare-col.good .at-compare-it .at-ico{color:var(--green)}
.at-compare-vs{position:absolute;left:50%;top:50%;width:9rem;height:9rem;margin:-4.5rem 0 0 -4.5rem;border-radius:50%;display:flex;align-items:center;justify-content:center;
  font:900 3rem/1 'ATInter';color:#fff;background:linear-gradient(135deg,var(--accent),var(--accent2));box-shadow:0 1rem 3rem var(--shadow);z-index:2}
.at-portrait .at-compare-row{flex-direction:column;gap:3rem}
.at-portrait .at-chapter{flex-direction:column;align-items:flex-start;gap:3rem;justify-content:center}
.at-portrait .at-chapter-num{font-size:20rem}
.at-portrait .at-faq{flex-direction:column;align-items:flex-start;justify-content:center}
.at-portrait .at-faq-q{width:auto}
`

const rich = (s) => esc(s).replace(/「([^」]+)」/g, '「<em>$1</em>」').replace(/`([^`]+)`/g, '<code>$1</code>')

export const DEMOS_A = {
  title: {
    build(el, p, ctx) {
      const box = mk('div', 'at-title', el)
      const kick = mk('div', 'at-title-kick', box, esc(p.kicker || 'TUTORIAL · 教程'))
      const h = mk('div', 'at-title-h', box)
      const lines = String(p.title || '').split('\n')
      const spans = []
      lines.forEach((ln, i) => {
        if (i) h.appendChild(document.createTextNode('\n'))
        for (const ch of Array.from(ln)) {
          const s = mk('span', '', h, esc(ch))
          s.style.display = 'inline-block'
          spans.push(s)
        }
      })
      const line = mk('div', 'at-title-line', box)
      const sub = mk('div', 'at-title-sub', box, esc(p.sub || ''))
      const tags = mk('div', 'at-title-tags', box)
      const tagEls = (p.tags || []).map((t, i) => mk('div', `at-tag${i === 0 ? ' on' : ''}`, tags, esc(t)))
      return {
        update(lt) {
          rise(kick, seg(lt, 0.05, 0.6), 1.4)
          spans.forEach((s, i) => {
            const k = seg(lt, 0.15 + i * 0.035, 0.75 + i * 0.035)
            const e = easeOut(k)
            s.style.opacity = fx(clamp01(k * 1.8))
            s.style.transform = `translate3d(0,${fx((1 - e) * 3.6)}rem,0)`
            s.style.filter = `blur(${fx((1 - e) * 0.6)}rem)`
          })
          const lk = easeOut(seg(lt, 0.7, 1.4))
          line.style.transform = `scaleX(${fx(lk)})`
          rise(sub, seg(lt, 0.9, 1.5), 1.6)
          tagEls.forEach((t, i) => pop(t, seg(lt, 1.25 + i * 0.12, 1.65 + i * 0.12)))
        },
        sfx(add) {
          tagEls.forEach((_, i) => add('pop', 1.3 + i * 0.12, -20))
        }
      }
    }
  },

  chapter: {
    build(el, p, ctx) {
      const box = mk('div', 'at-chapter', el)
      const n = String(p.n || 1).padStart(2, '0')
      const num = mk('div', 'at-chapter-num', box, `${n}<b>${n}</b>`)
      const fill = num.querySelector('b')
      const r = mk('div', 'at-chapter-r', box)
      const k = mk('div', 'at-chapter-k', r, `STEP ${n} · 第 ${p.n || 1} 步`)
      const t = mk('div', 'at-chapter-t', r, esc(p.title || ''))
      const items = mk('div', 'at-chapter-items', r)
      const its = (p.items || []).map((x) => mk('div', 'at-chapter-it', items, `<i></i><span>${esc(x)}</span>`))
      const chs = (ctx.story.chapters || []).map((c) => c.n)
      const steps = mk('div', 'at-chapter-steps', el)
      const stepEls = chs.map((c) => ({ c, i: mk('i', '', mk('div', 'at-chapter-step', steps)) }))
      return {
        update(lt) {
          const nk = easeOut(seg(lt, 0, 0.7))
          num.style.opacity = fx(clamp01(lt / 0.3))
          num.style.transform = `translate3d(${fx((1 - nk) * -6)}rem,0,0)`
          fill.style.clipPath = `inset(0 ${fx((1 - easeOut(seg(lt, 0.35, 1.1))) * 100, 2)}% 0 0)`
          slideX(k, seg(lt, 0.2, 0.7), 3)
          slideX(t, seg(lt, 0.3, 0.85), 4)
          its.forEach((it, i) => slideX(it, seg(lt, 0.7 + i * 0.16, 1.15 + i * 0.16), 3))
          stepEls.forEach((s) => {
            s.i.style.width = s.c < p.n ? '100%' : s.c === p.n ? `${fx(easeOut(seg(lt, 0.4, 1.4)) * 100, 1)}%` : '0%'
          })
        }
      }
    }
  },

  concept: {
    build(el, p, ctx) {
      const wrap = mk('div', 'at-concept', el)
      const card = mk('div', 'at-card', wrap)
      const badge = mk('div', 'at-badge', card)
      icon(p.icon || 'bulb', '', badge)
      const r = mk('div', '', card)
      r.style.flex = '1'
      const term = mk('div', 'at-concept-term', r, esc(p.term || ''))
      const en = mk('div', 'at-concept-en', r, esc(p.en || ''))
      const rule = mk('div', 'at-concept-rule', r)
      const text = mk('div', 'at-concept-text', r, rich(p.text || ''))
      let code = null
      let codeT = null
      if (p.code) {
        code = mk('div', 'at-chip-code', r)
        icon('code', '', code)
        codeT = mk('span', '', code)
      }
      return {
        update(lt, d) {
          pop(badge, seg(lt, 0.05, 0.55))
          slideX(term, seg(lt, 0.15, 0.6), 3)
          slideX(en, seg(lt, 0.3, 0.75), 3)
          rule.style.transform = `scaleX(${fx(easeOut(seg(lt, 0.4, 1)))})`
          rule.style.transformOrigin = 'left'
          rise(text, seg(lt, 0.55, 1.1), 1.6)
          if (code) {
            rise(code, seg(lt, 1.1, 1.5), 1.2)
            const k = seg(lt, 1.35, Math.min(d - 0.4, 1.35 + p.code.length * 0.045))
            codeT.innerHTML = `${esc(typed(p.code, k))}${k < 1 ? '<span class="at-caret"></span>' : ''}`
          }
        }
      }
    }
  },

  quote: {
    build(el, p) {
      const box = mk('div', 'at-quote', el)
      const mark = mk('div', 'at-quote-mark', box, '“')
      const t = mk('div', 'at-quote-t', box)
      const chars = Array.from(String(p.text || ''))
      const spans = chars.map((c) => mk('span', '', t, esc(c)))
      const sub = mk('div', 'at-quote-sub', box, esc(p.sub || ''))
      return {
        update(lt) {
          pop(mark, seg(lt, 0, 0.5))
          spans.forEach((s, i) => {
            const k = seg(lt, 0.2 + i * 0.045, 0.6 + i * 0.045)
            s.style.opacity = fx(k)
            s.style.transform = `translate3d(0,${fx((1 - easeOut(k)) * 2)}rem,0) scale(${fx(lerp(1.25, 1, easeOut(k)))})`
          })
          rise(sub, seg(lt, 0.4 + chars.length * 0.045, 0.9 + chars.length * 0.045), 1.5)
        }
      }
    }
  },

  stat: {
    build(el, p) {
      const box = mk('div', 'at-stat', el)
      const v = mk('div', 'at-stat-v', box)
      const l = mk('div', 'at-stat-l', box, esc(p.label || ''))
      const s = mk('div', 'at-stat-s', box, esc(p.sub || ''))
      const chips = mk('div', 'at-stat-chips', box)
      const chipEls = (p.chips || []).map((c) => mk('div', 'at-tag', chips, esc(c)))
      const target = Number(p.value) || 0
      return {
        update(lt) {
          const k = easeOut(seg(lt, 0.15, 1.5))
          const val = Math.round(target * k)
          v.innerHTML = `${val.toLocaleString('en-US')}<small>${esc(p.suffix || '')}</small>`
          rise(v, seg(lt, 0, 0.4), 2)
          rise(l, seg(lt, 0.6, 1.1), 1.4)
          rise(s, seg(lt, 0.85, 1.35), 1.4)
          chipEls.forEach((c, i) => pop(c, seg(lt, 1.2 + i * 0.12, 1.6 + i * 0.12)))
        },
        sfx(add) {
          add('number-roll', 0.15, -18)
        }
      }
    }
  },

  bullets: {
    build(el, p, ctx) {
      const box = mk('div', 'at-bullets', el)
      const h = mk('div', 'at-h at-bullets-h', box, esc(p.title || ''))
      const list = mk('div', 'at-bullets-list', box)
      const items = (p.items || []).map((x) => (typeof x === 'string' ? { text: x } : x))
      const cols = items.length >= 5 ? 2 : items.length === 4 && ctx.land ? 2 : 1
      list.style.setProperty('--cols', String(cols))
      const els = items.map((it, i) => {
        const e = mk('div', 'at-card at-bullet', list)
        mk('div', 'at-n', e, String(i + 1).padStart(2, '0'))
        icon(it.icon || 'check', '', e)
        mk('div', 'at-bullet-t', e, esc(it.text || ''))
        return e
      })
      const cues = ctx.cues
      return {
        update(lt, d) {
          rise(h, seg(lt, 0, 0.5), 1.6)
          const at = cueTimes(els.length, cues, d, 0.4, 0.55)
          els.forEach((e, i) => {
            rise(e, seg(lt, at[i], at[i] + 0.45), 2)
            const on = lt >= at[i] && (i === els.length - 1 || lt < at[i + 1])
            e.classList.toggle('on', on && els.length > 1)
          })
        },
        sfx(add) {
          cueTimes(els.length, cues, ctx.shot.d, 0.4, 0.55).forEach((t) => add('pop', t, -22))
        }
      }
    }
  },

  checklist: {
    build(el, p, ctx) {
      const box = mk('div', 'at-check', el)
      const h = mk('div', 'at-h', box, esc(p.title || ''))
      const list = mk('div', 'at-check-list', box)
      const items = (p.items || []).map((x) => (typeof x === 'string' ? { text: x } : x))
      const els = items.map((it) => {
        const e = mk('div', 'at-card at-check-it', list)
        const b = mk('div', 'at-box', e)
        const ic = icon('check', '', b)
        const parts = String(it.text || '').match(/^(.*?)([A-Za-z][\w.]+(?:\s[\w.]+)?)?$/) || [it.text, it.text, '']
        mk('div', 'at-check-t', e, `${esc(parts[1] || '')}${parts[2] ? `<code>${esc(parts[2])}</code>` : ''}`)
        return { e, ic }
      })
      const cues = ctx.cues
      return {
        update(lt, d) {
          rise(h, seg(lt, 0, 0.5), 1.6)
          const at = cueTimes(els.length, cues, d, 0.45, 0.6)
          els.forEach((x, i) => {
            rise(x.e, seg(lt, 0.2 + i * 0.1, 0.6 + i * 0.1), 1.6)
            const done = lt >= at[i] + 0.25
            x.e.classList.toggle('done', done)
            const k = easeOutBack(seg(lt, at[i] + 0.25, at[i] + 0.55), 2.4)
            x.ic.style.transform = `scale(${fx(done ? k : 0)})`
          })
        },
        sfx(add) {
          cueTimes(els.length, cues, ctx.shot.d, 0.45, 0.6).forEach((t) => add('correct', t + 0.25, -18))
        }
      }
    }
  },

  tip: {
    build(el, p) {
      const kind = p.kind === 'warn' ? 'warn' : p.kind === 'ok' ? 'ok' : 'tip'
      const tone = { warn: 'var(--amber)', ok: 'var(--green)', tip: 'var(--cyan)' }[kind]
      const wrap = mk('div', 'at-tip', el)
      wrap.style.setProperty('--tone', tone)
      const card = mk('div', 'at-card', wrap)
      const ic = mk('div', 'at-tip-ico', card)
      icon(kind === 'warn' ? 'alert-triangle' : kind === 'ok' ? 'circle-check' : 'bulb', '', ic)
      const r = mk('div', '', card)
      const k = mk('div', 'at-tip-k', r, { warn: 'NOTICE · 注意', ok: 'WHY · 原因', tip: 'TIP · 小技巧' }[kind])
      const t = mk('div', 'at-tip-t', r, esc(p.title || ''))
      const x = mk('div', 'at-tip-x', r, rich(p.text || ''))
      return {
        update(lt) {
          rise(card, seg(lt, 0, 0.5), 2)
          const pk = seg(lt, 0.2, 0.7)
          pop(ic, pk)
          if (kind === 'warn' && lt > 0.7) ic.style.transform = `rotate(${fx(Math.sin((lt - 0.7) * 22) * Math.exp(-(lt - 0.7) * 4) * 8)}deg)`
          slideX(k, seg(lt, 0.3, 0.7), 2)
          slideX(t, seg(lt, 0.4, 0.85), 2.4)
          rise(x, seg(lt, 0.65, 1.15), 1.2)
        },
        sfx(add) {
          add(kind === 'warn' ? 'warning' : 'notify-soft', 0.25, -16)
        }
      }
    }
  },

  faq: {
    build(el, p, ctx) {
      const box = mk('div', 'at-faq', el)
      const q = mk('div', 'at-faq-q', box)
      const qk = mk('div', 'at-faq-qk', q, 'Q')
      const qt = mk('div', 'at-faq-qt', q, esc(p.q || ''))
      const a = mk('div', 'at-faq-a', box)
      const its = (p.a || []).map((x, i) => mk('div', 'at-card at-faq-it', a, `<b>${i + 1}</b><span>${rich(x).replace(/&#39;|'/g, "'")}</span>`))
      return {
        update(lt, d) {
          pop(qk, seg(lt, 0, 0.45))
          slideX(qt, seg(lt, 0.15, 0.65), -3)
          const at = cueTimes(its.length, ctx.cues, d, 0.7, 0.6, 0.35)
          its.forEach((e, i) => slideX(e, seg(lt, at[i], at[i] + 0.45), 4))
        }
      }
    }
  },

  keys: {
    build(el, p) {
      const box = mk('div', 'at-keys', el)
      const row = mk('div', 'at-keys-row', box)
      const keys = (p.keys || []).map((k, i) => {
        if (i) mk('div', 'at-keys-plus', row, '+')
        return mk('div', 'at-key', row, esc(k))
      })
      const t = mk('div', 'at-keys-t', box, esc(p.text || ''))
      return {
        update(lt) {
          keys.forEach((k, i) => {
            rise(k, seg(lt, 0.1 + i * 0.12, 0.5 + i * 0.12), 2.4)
            const down = lt > 1 + i * 0.18 && lt < 2.4
            k.classList.toggle('down', down)
          })
          rise(t, seg(lt, 0.6, 1.1), 1.2)
        },
        sfx(add) {
          keys.forEach((_, i) => add('keyboard', 1 + i * 0.18, -16))
        }
      }
    }
  },

  outro: {
    build(el, p) {
      const box = mk('div', 'at-outro', el)
      const h = mk('div', 'at-outro-h', box, esc(p.title || '下期见'))
      const s = mk('div', 'at-outro-s', box, esc(p.sub || ''))
      const btns = mk('div', 'at-outro-btns', box)
      const defs = [['heart', '点赞'], ['star', '收藏'], ['user-plus', '关注']]
      const bs = defs.map(([ic, tx]) => {
        const b = mk('div', 'at-outro-btn', btns)
        icon(ic, '', b)
        mk('span', '', b, tx)
        return b
      })
      const items = mk('div', 'at-outro-items', box)
      const its = (p.items || []).map((x) => mk('div', '', items, `✦ ${esc(x)}`))
      return {
        update(lt) {
          rise(h, seg(lt, 0, 0.6), 3)
          rise(s, seg(lt, 0.3, 0.8), 1.6)
          bs.forEach((b, i) => {
            pop(b, seg(lt, 0.6 + i * 0.15, 1 + i * 0.15))
            b.classList.toggle('on', lt > 1.4 + i * 0.35)
          })
          its.forEach((x, i) => rise(x, seg(lt, 1.2 + i * 0.2, 1.6 + i * 0.2), 1))
        },
        sfx(add) {
          ;[0, 1, 2].forEach((i) => add('like', 1.4 + i * 0.35, -16))
        }
      }
    }
  },

  compare: {
    build(el, p, ctx) {
      const box = mk('div', 'at-compare', el)
      const h = mk('div', 'at-h at-compare-h', box, esc(p.title || ''))
      const row = mk('div', 'at-compare-row', box)
      const col = (cls, data, ic) => {
        const c = mk('div', `at-card at-compare-col ${cls}`, row)
        const ch = mk('div', 'at-compare-ch', c)
        icon(ic, '', ch)
        mk('span', '', ch, esc((data && data.title) || ''))
        const its = ((data && data.items) || []).map((x) => {
          const e = mk('div', 'at-compare-it', c)
          icon(ic, '', e)
          mk('span', '', e, esc(x))
          return e
        })
        return { c, its }
      }
      const bad = col('bad', p.bad, 'x')
      const vs = mk('div', 'at-compare-vs', row, 'VS')
      const good = col('good', p.good, 'check')
      return {
        update(lt, d) {
          rise(h, seg(lt, 0, 0.5), 1.4)
          const half = Math.max(1.2, Math.min(d * 0.45, 2.6))
          rise(bad.c, seg(lt, 0.15, 0.6), 2)
          bad.its.forEach((e, i) => slideX(e, seg(lt, 0.45 + i * 0.22, 0.85 + i * 0.22), -2))
          pop(vs, seg(lt, half - 0.2, half + 0.2))
          rise(good.c, seg(lt, half, half + 0.45), 2)
          good.its.forEach((e, i) => slideX(e, seg(lt, half + 0.3 + i * 0.22, half + 0.7 + i * 0.22), 2))
        },
        sfx(add) {
          const half = Math.max(1.2, Math.min(ctx.shot.d * 0.45, 2.6))
          add('error', 0.5, -22)
          add('correct', half + 0.35, -18)
        }
      }
    }
  }
}
