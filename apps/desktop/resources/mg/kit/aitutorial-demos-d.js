/**
 * aitutorial 讲解动画（四）：Codex 演示和提示词 —— codex（idle 空对话 / chat 一句话 / prompt 输入提示词 / plan 列计划 / work 逐项完成 /
 * approve 批准命令 / done 改动汇总 / fix 修改指令）、prompt 提示词拆解（六个部分着色、逐段高亮、复制）。
 * 连着的几镜 codex（或 prompt）是同一个窗口：外框位置一样，镜头之间直接接上（aitutorial.js 里 cont）。
 */
import { arc, clamp01, CURSOR_SVG, cueTimes, easeInOut, easeOut, esc, fx, icon, lerp, mk, pop, rise, seg, slideX, typed } from './aitutorial-util.js'

export const CSS_D = `
.at-cx{position:relative;width:146rem;height:70rem;max-width:100%}
.at-cx-win{position:absolute;inset:0;border-radius:2rem;overflow:hidden;display:flex;background:var(--cx-bg);border:1px solid var(--cx-line);box-shadow:var(--cx-shadow)}
.at-cx-side{width:30rem;flex:none;background:var(--cx-side);border-right:1px solid var(--cx-line);padding:2.4rem 2rem;display:flex;flex-direction:column;gap:1.2rem}
.at-cx-side .at-win-dots{margin-bottom:2rem}
.at-cx-new{display:flex;align-items:center;gap:1.2rem;padding:1.4rem 1.6rem;border-radius:1.2rem;background:var(--cx-chip);font:600 2rem/1 'ATInter','ATSans';color:var(--cx-text)}
.at-cx-new .at-ico{width:2.4rem;height:2.4rem}
.at-cx-sec{font:600 1.7rem/1 'ATInter';color:var(--cx-muted);margin-top:1.8rem;letter-spacing:.04em}
.at-cx-th{display:flex;align-items:center;gap:1.2rem;padding:1.3rem 1.6rem;border-radius:1.2rem;font:500 2rem/1.2 'ATSans';color:var(--cx-muted)}
.at-cx-th .at-ico{width:2.2rem;height:2.2rem}
.at-cx-th.on{background:var(--cx-hover);color:var(--cx-text)}
.at-cx-main{flex:1;position:relative;display:flex;flex-direction:column;min-width:0}
.at-cx-top{height:6.4rem;display:flex;align-items:center;justify-content:space-between;padding:0 3rem;border-bottom:1px solid var(--cx-line);font:600 2.1rem/1 'ATInter','ATSans';color:var(--cx-text2)}
.at-cx-top .at-cx-brand{display:flex;align-items:center;gap:1.2rem}
.at-cx-top .at-cx-brand img{width:3rem;height:3rem}
.at-cx-chips{display:flex;gap:1rem}
.at-cx-chip{font:600 1.7rem/1 'ATInter','ATSans';padding:.9rem 1.4rem;border-radius:99rem;background:var(--cx-chip);color:var(--cx-muted)}
.at-cx-feed{flex:1;position:relative;overflow:hidden;padding:2.4rem 5rem 0}
.at-cx.slim .at-cx-box{padding:1.4rem 2.4rem 1.2rem;margin-bottom:2.4rem}
.at-cx.slim .at-cx-tools{margin-top:.8rem}
.at-cx-hello{position:absolute;left:0;right:0;top:28%;text-align:center;font:700 4.4rem/1.2 'ATInter','ATSans';color:var(--cx-text)}
.at-cx-hello small{display:block;font:500 2.2rem/1 'ATSans';color:var(--cx-muted);margin-top:2rem}
.at-cx-user{margin-left:auto;max-width:80%;padding:2rem 2.6rem;border-radius:2rem 2rem .6rem 2rem;background:var(--cx-bubble);font:500 2.7rem/1.55 'ATSans';color:var(--cx-text);white-space:pre-wrap}
.at-cx-user.clip{max-height:9.6rem;overflow:hidden;-webkit-mask-image:linear-gradient(#000 45%,transparent)}
.at-cx-ai{margin-top:2rem;display:flex;gap:1.8rem;align-items:flex-start}
.at-cx-av{width:4.6rem;height:4.6rem;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;background:var(--cx-av);border:1px solid var(--cx-line)}
.at-cx-av img{width:3rem;height:3rem}
.at-cx-txt{font:500 2.8rem/1.6 'ATSans';color:var(--cx-text2);padding-top:.4rem;flex:1}
.at-cx-plan{margin-top:1.2rem;border:1px solid var(--cx-line);border-radius:1.6rem;padding:1.6rem 2.4rem;background:var(--cx-side)}
.at-cx-plan-h{font:700 2rem/1 'ATInter','ATSans';color:var(--cx-muted);margin-bottom:1.6rem;display:flex;justify-content:space-between}
.at-cx-step{display:flex;align-items:center;gap:1.6rem;padding:.55rem 0;font:500 2.6rem/1.3 'ATSans';color:var(--cx-text2)}
.at-cx-st{width:3.2rem;height:3.2rem;border-radius:50%;border:.25rem solid var(--cx-muted);flex:none;display:flex;align-items:center;justify-content:center;color:#fff}
.at-cx-st .at-ico{width:2.2rem;height:2.2rem}
.at-cx-st .at-ico svg{stroke-width:3}
.at-cx-step.done .at-cx-st{background:var(--green);border-color:var(--green)}
.at-cx-step.done{color:var(--cx-muted)}
.at-cx-step.run .at-cx-st{border-color:var(--blue);border-top-color:transparent}
.at-cx-step.run{color:var(--cx-text)}
.at-cx-log{margin-top:1.6rem;display:flex;flex-direction:column;gap:.9rem}
.at-cx-logl{display:flex;align-items:center;gap:1.2rem;font:500 2rem/1 'ATMono';color:var(--cx-muted)}
.at-cx-logl .at-ico{width:2.2rem;height:2.2rem;color:var(--cx-muted)}
.at-cx-logl b{color:var(--green);font-weight:600}
.at-cx-logl em{color:var(--red);font-style:normal}
.at-cx-box{position:relative;margin:0 5rem 3.4rem;border-radius:2.2rem;background:var(--cx-input);border:1px solid var(--cx-line);padding:2.2rem 2.6rem 1.8rem;box-shadow:var(--cx-box-shadow)}
/* 输入框：里面只有一个 span（字 + 光标都在这一个 span 里）。以前字和光标是两个弹性子项，光标一闪就多出一行、把输入框撑高 */
.at-cx-in{font:500 2.6rem/1.5 'ATSans';color:var(--cx-text);min-height:3.9rem;max-height:20rem;overflow:hidden;white-space:pre-wrap;display:flex;flex-direction:column;justify-content:flex-end}
.at-cx-in > span{display:block}
.at-cx-in.ph{color:var(--cx-muted)}
.at-cx-in .at-caret{margin-left:0;margin-right:.08em}
.at-cx-tools{display:flex;justify-content:space-between;align-items:center;margin-top:1.6rem}
.at-cx-tools .l{display:flex;gap:1rem}
.at-cx-send{width:5rem;height:5rem;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--cx-send);color:var(--cx-muted)}
.at-cx-send.on{background:var(--cx-send-on);color:var(--cx-send-ink)}
.at-cx-send .at-ico{width:2.6rem;height:2.6rem}
.at-cx-appr{position:absolute;left:50%;bottom:16rem;width:76rem;transform:translateX(-50%);border-radius:2rem;background:var(--cx-input);border:1px solid var(--cx-line);
  box-shadow:0 3rem 8rem var(--shadow);padding:3rem 3.4rem}
.at-cx-appr h4{margin:0 0 1.8rem;font:700 2.6rem/1.2 'ATSans';color:var(--cx-text);display:flex;align-items:center;gap:1.2rem}
.at-cx-appr h4 .at-ico{width:3rem;height:3rem;color:var(--amber)}
.at-cx-appr pre{margin:0;padding:1.8rem 2rem;border-radius:1.2rem;background:#0d0d0f;font:500 2.3rem/1 'ATMono';color:#a5e88b}
.at-cx-btns{display:flex;justify-content:flex-end;gap:1.4rem;margin-top:2.4rem}
.at-cx-btn{padding:1.4rem 2.6rem;border-radius:1.2rem;font:700 2.2rem/1 'ATSans';color:var(--cx-text2);background:var(--cx-chip)}
.at-cx-btn.ok{background:var(--cx-send-on);color:var(--cx-send-ink)}
.at-cx-files{margin-top:1.6rem;border:1px solid var(--cx-line);border-radius:1.6rem;overflow:hidden}
.at-cx-file{display:flex;align-items:center;gap:1.6rem;padding:1.5rem 2.2rem;border-top:1px solid var(--cx-line);font:500 2.6rem/1 'ATMono';color:var(--cx-text)}
.at-cx-file:first-child{border-top:0}
.at-cx-file .at-ico{width:2.4rem;height:2.4rem;color:var(--blue)}
.at-cx-file b{color:var(--green);font-weight:600}
.at-cx-file em{color:var(--red);font-style:normal}
/* 只有最后那条说明靠右（图标也是 span，不能一起 margin-left:auto，不然整行被挤到中间） */
.at-cx-file > span:not(.at-ico){margin-left:auto;font:500 2.3rem/1 'ATSans';color:var(--cx-muted)}
.at-cx-done{margin-top:1.6rem;display:flex;align-items:center;gap:1.2rem;font:600 2.8rem/1.3 'ATSans';color:var(--green)}
.at-cx-done .at-ico{width:3rem;height:3rem}
.at-cx-bad{margin-top:1.6rem;width:34rem;height:19rem;border-radius:1.4rem;overflow:hidden;position:relative;background:linear-gradient(135deg,#ff00cc,#3333ff,#00ffcc)}
.at-cx-bad i{position:absolute;left:50%;top:50%;width:7rem;height:7rem;margin:-3.5rem;background:rgba(255,255,255,.85);border-radius:.6rem}

.at-pr{position:relative;width:146rem;max-width:100%}
.at-pr-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:2.6rem}
.at-pr-copy{display:flex;align-items:center;gap:1rem;padding:1.3rem 2.2rem;border-radius:1.2rem;font:700 2.2rem/1 'ATSans';color:var(--text);background:var(--soft);border:1px solid var(--line)}
.at-light .at-pr-copy{background:#fff;box-shadow:0 .8rem 2rem rgba(15,23,42,.07)}
.at-pr-copy .at-ico{width:2.6rem;height:2.6rem}
.at-pr-copy.on{background:var(--green);color:#fff;border-color:transparent}
.at-pr-doc{padding:2.8rem 3.4rem;display:flex;flex-direction:column;gap:1.3rem}
.at-pr-part{display:flex;gap:2.2rem;align-items:flex-start;padding:1.3rem 1.8rem;border-radius:1.4rem;position:relative}
/* 高亮框是一层叠在上面的描边（透明度跟着时间渐变），不用切 class：以前换一段时整片先全亮一下再暗下去 */
.at-pr-part::after{content:'';position:absolute;inset:0;border-radius:1.4rem;background:var(--soft);box-shadow:inset 0 0 0 .22rem var(--c);opacity:var(--hk,0);pointer-events:none}
.at-pr-tag{flex:none;width:19rem;padding:1.1rem 0;text-align:center;border-radius:1rem;font:800 2.5rem/1 'ATSans';color:#fff;position:relative;z-index:1}
.at-pr-txt{font:500 2.75rem/1.5 'ATSans';color:var(--text);position:relative;z-index:1}
`

const PART_COLORS = ['#ff3b6b', '#4f8cff', '#0ea5e9', '#8b5cf6', '#f59e0b', '#10b981']
const PLACEHOLDER = '让 Codex 帮你做点什么…'
const CARET = '<span class="at-caret"></span>'

function codexShell(el, ctx, opts = {}) {
  const wrap = mk('div', 'at-cx', el)
  const win = mk('div', 'at-cx-win', wrap)
  const side = mk('div', 'at-cx-side', win)
  mk('div', 'at-win-dots', side, '<i></i><i></i><i></i>')
  const nw = mk('div', 'at-cx-new', side)
  icon('message', '', nw)
  mk('span', '', nw, '新对话')
  mk('div', 'at-cx-sec', side, '项目')
  const th1 = mk('div', 'at-cx-th on', side)
  icon('folder', '', th1)
  mk('span', '', th1, 'logo-burst')
  const th2 = mk('div', 'at-cx-th', side)
  icon('message', '', th2)
  mk('span', '', th2, opts.thread || '3D 开场动画')
  const main = mk('div', 'at-cx-main', win)
  const top = mk('div', 'at-cx-top', main)
  mk('div', 'at-cx-brand', top, `<img src="kb-mg://lib/mg/assets/ailogos/codex-color.svg"><span>Codex</span>`)
  mk('div', 'at-cx-chips', top, '<span class="at-cx-chip">本地</span><span class="at-cx-chip">智能体模式</span><span class="at-cx-chip">~/logo-burst</span>')
  const feed = mk('div', 'at-cx-feed', main)
  const box = mk('div', 'at-cx-box', main)
  const input = mk('div', 'at-cx-in ph', box, `<span>${PLACEHOLDER}</span>`)
  const tools = mk('div', 'at-cx-tools', box)
  mk('div', 'l', tools, '<span class="at-cx-chip">＋ 附件</span><span class="at-cx-chip">自动批准：关</span>')
  const send = mk('div', 'at-cx-send', tools)
  icon('send', '', send)
  const cursor = mk('div', 'at-cursor', wrap, CURSOR_SVG)
  cursor.style.opacity = '0'
  const ripple = mk('div', 'at-ripple', wrap)
  return { wrap, feed, box, input, send, cursor, ripple }
}
/** 光标从 a 弧线移到元素 target 的中心，t1 时点击 */
function clickAt(sh, target, lt, t0, t1) {
  const wr = sh.wrap.getBoundingClientRect()
  const r = target.getBoundingClientRect()
  const to = [r.left - wr.left + r.width * 0.5, r.top - wr.top + r.height * 0.55]
  const from = [wr.width * 0.62, wr.height * 0.46]
  const [x, y] = arc(from, to, seg(lt, t0, t1 - 0.12))
  sh.cursor.style.left = `${x}px`
  sh.cursor.style.top = `${y}px`
  sh.cursor.style.opacity = fx(seg(lt, t0 - 0.1, t0 + 0.15) * (1 - seg(lt, t1 + 0.6, t1 + 0.9)))
  const rk = seg(lt, t1, t1 + 0.45)
  sh.ripple.style.left = `${to[0]}px`
  sh.ripple.style.top = `${to[1]}px`
  sh.ripple.style.opacity = fx(rk > 0 && rk < 1 ? 1 - rk : 0)
  sh.ripple.style.transform = `scale(${fx(0.4 + rk)})`
  return lt >= t1
}
function aiRow(feed, html) {
  const row = mk('div', 'at-cx-ai', feed)
  mk('div', 'at-cx-av', row, '<img src="kb-mg://lib/mg/assets/ailogos/codex-color.svg">')
  const txt = mk('div', 'at-cx-txt', row, html || '')
  return { row, txt }
}

function codexDemo(el, p, ctx) {
  const phase = p.phase || 'idle'
  const sh = codexShell(el, ctx)
  if (!['idle', 'prompt'].includes(phase)) sh.wrap.classList.add('slim')
  const prompt = String(p.prompt || '')
  let parts = {}
  if (phase === 'idle') {
    parts.hello = mk('div', 'at-cx-hello', sh.feed, '要在 logo-burst 里做点什么？<small>Codex 会读你的项目、改文件、跑命令</small>')
  } else if (phase === 'prompt') {
    parts.hello = mk('div', 'at-cx-hello', sh.feed, '要在 logo-burst 里做点什么？<small>Codex 会读你的项目、改文件、跑命令</small>')
  } else {
    parts.user = mk('div', `at-cx-user${prompt.length > 120 ? ' clip' : ''}`, sh.feed, esc(prompt))
    if (phase === 'chat' || phase === 'fix') {
      parts.ai = aiRow(sh.feed, '')
      if (phase === 'chat') parts.bad = mk('div', 'at-cx-bad', parts.ai.txt.parentNode, '<i></i>')
      if (phase === 'fix' && p.files) {
        parts.files = mk('div', 'at-cx-files', sh.feed)
        parts.fileEls = p.files.map((f) => mk('div', 'at-cx-file', parts.files, `${icon('file-code').outerHTML}${esc(f.name)}<b>+${f.add || 0}</b>${f.del ? `<em>−${f.del}</em>` : ''}`))
      }
    }
    if (phase === 'plan' || phase === 'work' || phase === 'approve' || phase === 'done') {
      parts.ai = aiRow(sh.feed, phase === 'plan' ? '' : '我会按这个计划来做：')
      const plan = mk('div', 'at-cx-plan', parts.ai.txt)
      const items = p.plan || ['读项目', '写代码', '运行']
      mk('div', 'at-cx-plan-h', plan, `<span>计划</span><span>${items.length} 步</span>`)
      parts.steps = items.map((x) => {
        const s = mk('div', 'at-cx-step', plan)
        const st = mk('div', 'at-cx-st', s)
        const ic = icon('check', '', st)
        mk('span', '', s, esc(x))
        return { s, ic }
      })
      parts.plan = plan
      if (phase === 'work') {
        parts.log = mk('div', 'at-cx-log', parts.ai.txt)
        const logs = [['file-code', '已编辑 <b>src/scene.js</b> <b>+182</b>'], ['file-code', '已编辑 <b>src/timeline.js</b> <b>+96</b>'], ['terminal-2', '运行 npm run dev']]
        parts.logEls = logs.map(([ic, h]) => mk('div', 'at-cx-logl', parts.log, `${icon(ic).outerHTML}<span>${h}</span>`))
      }
      if (phase === 'approve') {
        const ap = mk('div', 'at-cx-appr', sh.wrap)
        mk('h4', '', ap, `${icon('alert-triangle').outerHTML}Codex 想要运行一个命令`)
        mk('pre', '', ap, esc(p.cmd || 'npm install'))
        const btns = mk('div', 'at-cx-btns', ap)
        mk('div', 'at-cx-btn', btns, '拒绝')
        parts.ok = mk('div', 'at-cx-btn ok', btns, '批准')
        parts.ap = ap
      }
      if (phase === 'done') {
        parts.files = mk('div', 'at-cx-files', parts.ai.txt)
        parts.fileEls = (p.files || []).map((f) => mk('div', 'at-cx-file', parts.files, `${icon('file-code').outerHTML}${esc(f.name)}<b>+${f.add || 0}</b>${f.del ? `<em>−${f.del}</em>` : ''}<span>${esc(f.note || '')}</span>`))
        parts.done = mk('div', 'at-cx-done', parts.ai.txt, `${icon('circle-check').outerHTML}<span>${esc(p.summary || '完成')}</span>`)
      }
    }
  }
  return {
    group: 'codex',
    update(lt, d) {
      const first = !ctx.shot.prevCodex
      if (first) rise(sh.wrap, seg(lt, 0, 0.5), 2.4, 0.02)
      else sh.wrap.style.opacity = '1'
      if (phase === 'idle') {
        rise(parts.hello, seg(lt, 0.4, 0.9), 2)
        // 光标闪：和占位字在同一行、同一个 span 里，闪的时候只是透明度变（不占不让位置，输入框高度不动）
        const blink = Math.floor(lt * 2) % 2 === 0
        sh.input.innerHTML = `<span><span class="at-caret" style="opacity:${blink ? 1 : 0}"></span>${PLACEHOLDER}</span>`
        // 指一下输入框
        sh.box.style.boxShadow = `0 0 0 ${fx(0.3 * seg(lt, 1, 1.4) * (1 - seg(lt, 2.6, 3)))}rem var(--accent)`
        return
      }
      if (phase === 'prompt') {
        parts.hello.style.opacity = fx(1 - seg(lt, 0.2, 0.5))
        const sendT = Math.max(1.6, d - 1.1)
        const k = seg(lt, 0.3, sendT - 0.5)
        const txt = typed(prompt, k)
        sh.input.classList.toggle('ph', !txt)
        sh.input.innerHTML = `<span>${txt ? `${esc(txt)}${k < 1 ? CARET : ''}` : PLACEHOLDER}</span>`
        sh.send.classList.toggle('on', !!txt)
        const clicked = clickAt(sh, sh.send, lt, sendT - 0.8, sendT)
        if (clicked) {
          sh.input.innerHTML = `<span>${PLACEHOLDER}</span>`
          sh.input.classList.add('ph')
          sh.send.classList.remove('on')
        }
        return
      }
      if (parts.user) {
        // 消息从输入框飞上来（只在 Codex 的第一镜动）
        const k = ctx.shot.prevCodexPhase === 'prompt' || first ? easeOut(seg(lt, 0, 0.5)) : 1
        parts.user.style.opacity = fx(clamp01(k * 1.5))
        parts.user.style.transform = `translate3d(0,${fx((1 - k) * 30)}rem,0)`
      }
      if (phase === 'chat' || phase === 'fix') {
        const rep = String(p.reply || '')
        const k = seg(lt, 0.8, 0.8 + Math.min(d * 0.5, rep.length * 0.05))
        rise(parts.ai.row, seg(lt, 0.6, 0.9), 1.4)
        parts.ai.txt.innerHTML = `${esc(typed(rep, k))}${k < 1 ? '<span class="at-caret"></span>' : ''}`
        if (parts.bad) {
          parts.ai.txt.parentNode.appendChild(parts.bad)
          rise(parts.bad, seg(lt, 0.8 + rep.length * 0.05, 1.2 + rep.length * 0.05), 1.4)
          parts.bad.firstChild.style.transform = `rotate(${fx(lt * 120)}deg)`
        }
        if (parts.fileEls) parts.fileEls.forEach((f, i) => slideX(f, seg(lt, k >= 1 ? 0 : 99, 0.4), 2))
        if (parts.files) rise(parts.files, seg(lt, 0.8 + Math.min(d * 0.5, rep.length * 0.05) + 0.2, 1.4 + Math.min(d * 0.5, rep.length * 0.05)), 1.4)
        return
      }
      if (parts.steps) {
        rise(parts.ai.row, seg(lt, first ? 0.5 : 0, first ? 0.9 : 0.01), 1.4)
        const n = parts.steps.length
        if (phase === 'plan') {
          const at = cueTimes(n, null, d, 0.9, 0.7, 0.2)
          parts.steps.forEach((x, i) => slideX(x.s, seg(lt, at[i], at[i] + 0.35), 2))
          parts.steps.forEach((x) => {
            x.s.classList.remove('done', 'run')
            x.ic.style.transform = 'scale(0)'
          })
        } else if (phase === 'work') {
          const at = cueTimes(n, ctx.cues, d, 0.3, 0.88, 0.25)
          parts.steps.forEach((x, i) => {
            x.s.style.opacity = '1'
            x.s.style.transform = 'none'
            const done = lt >= at[i]
            const run = !done && (i === 0 || lt >= at[i - 1])
            x.s.classList.toggle('done', done)
            x.s.classList.toggle('run', run)
            x.ic.style.transform = `scale(${fx(done ? easeOut(seg(lt, at[i], at[i] + 0.25)) : 0)})`
            const st = x.s.firstChild
            st.style.transform = run ? `rotate(${fx(lt * 400)}deg)` : 'none'
          })
          parts.logEls.forEach((e, i) => rise(e, seg(lt, at[Math.min(n - 1, 2 + i)] - 0.2, at[Math.min(n - 1, 2 + i)] + 0.2), 1))
        } else {
          parts.steps.forEach((x) => {
            x.s.style.opacity = '1'
            x.s.style.transform = 'none'
            x.s.classList.add('done')
            x.s.classList.remove('run')
            x.ic.style.transform = 'scale(1)'
          })
          parts.plan.style.opacity = phase === 'done' ? fx(1 - 0.5 * seg(lt, 0, 0.4)) : '1'
        }
        if (phase === 'approve') {
          rise(parts.ap, seg(lt, 0.3, 0.75), 3)
          const clicked = clickAt(sh, parts.ok, lt, Math.max(1.2, d - 2.2), Math.max(1.8, d - 1.2))
          if (clicked) parts.ap.style.opacity = fx(1 - seg(lt, Math.max(1.8, d - 1.2) + 0.2, Math.max(1.8, d - 1.2) + 0.5))
        }
        if (phase === 'done') {
          parts.plan.style.display = lt > 0.4 ? 'none' : 'block'
          const at = cueTimes(parts.fileEls.length, ctx.cues, d, 0.6, 0.6, 0.3)
          rise(parts.files, seg(lt, 0.4, 0.8), 1.6)
          parts.fileEls.forEach((f, i) => slideX(f, seg(lt, at[i], at[i] + 0.35), 2))
          rise(parts.done, seg(lt, at[at.length - 1] + 0.5, at[at.length - 1] + 0.9), 1.2)
        }
      }
    },
    sfx(add) {
      if (phase === 'prompt') {
        add('keyboard', 0.3, -20)
        add('keyboard', 0.3 + (ctx.shot.d - 1.4) / 2, -22)
        add('send', Math.max(1.6, ctx.shot.d - 1.1), -14)
      }
      if (phase === 'work') cueTimes((p.plan || []).length, ctx.cues, ctx.shot.d, 0.3, 0.88, 0.25).forEach((t) => add('correct', t, -22))
      if (phase === 'approve') {
        add('popup', 0.3, -16)
        add('mouse-click', Math.max(1.8, ctx.shot.d - 1.2), -12)
      }
      if (phase === 'done') add('success', 0.5, -16)
      if (phase === 'chat' || phase === 'fix') add('message-in', 0.7, -16)
    }
  }
}

function promptDemo(el, p, ctx) {
  const wrap = mk('div', 'at-pr', el)
  const head = mk('div', 'at-pr-head', wrap)
  const h = mk('div', 'at-h', head, esc(p.title || '提示词'))
  h.style.fontSize = '4rem'
  const copy = mk('div', 'at-pr-copy', head)
  icon('copy', '', copy)
  const copyT = mk('span', '', copy, '复制')
  const doc = mk('div', 'at-card at-pr-doc', wrap)
  const parts = (p.parts || []).map((x, i) => {
    const e = mk('div', 'at-pr-part', doc)
    e.style.setProperty('--c', PART_COLORS[i % PART_COLORS.length])
    const tag = mk('div', 'at-pr-tag', e, esc(x.tag || ''))
    tag.style.background = PART_COLORS[i % PART_COLORS.length]
    mk('div', 'at-pr-txt', e, esc(x.text || ''))
    return e
  })
  const focus = Number(p.focus)
  return {
    group: 'prompt',
    update(lt, d) {
      const first = !ctx.shot.prevPrompt
      if (first) rise(wrap, seg(lt, 0, 0.5), 2.4, 0.02)
      else wrap.style.opacity = '1'
      // 每一段：高亮框的浓淡（hot）和整段的透明度（不是当前这段就压暗），从上一镜的样子渐变到这一镜的样子。
      // 以前直接切 class，新的一镜开头 0.2 秒里所有段都是全亮的，换一段就整片闪一下
      const prevF = ctx.shot.prevPrompt ? Number(ctx.shot.prevFocus) : -1
      const hotOf = (f, i) => (f >= 0 && i === f ? 1 : 0)
      const opOf = (f, i) => (f >= 0 ? (i === f ? 1 : 0.32) : 1)
      const k = easeInOut(seg(lt, 0.05, 0.55))
      const intro = focus === -1 && first
      const at = intro ? cueTimes(parts.length, ctx.cues, d, 0.4, 0.8, 0.25) : null
      parts.forEach((e, i) => {
        if (intro) slideX(e, seg(lt, at[i], at[i] + 0.4), 3)
        else {
          e.style.transform = 'none'
          e.style.opacity = fx(lerp(opOf(prevF, i), opOf(focus, i), k))
        }
        e.style.setProperty('--hk', fx(lerp(hotOf(prevF, i), hotOf(focus, i), k)))
      })
      // 复制按钮（完整提示词那一镜）
      const copied = focus === -2 && lt > 1.4
      copy.classList.toggle('on', copied)
      copyT.textContent = copied ? '已复制' : '复制'
      copy.style.transform = `scale(${fx(focus === -2 && lt > 1.3 && lt < 1.45 ? 0.94 : 1)})`
    },
    sfx(add) {
      if (focus === -2) add('click', 1.35, -14)
      if (focus >= 0) add('light-sweep', 0.15, -24)
    }
  }
}

export const DEMOS_D = {
  codex: { build: codexDemo },
  prompt: { build: promptDemo }
}
