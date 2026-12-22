/**
 * aitutorial 讲解动画（二）：图解类 —— diagram 关系图（pair / chain / tree / hub / sum）、flow 步骤流程、timeline 动画时间轴、
 * files 项目文件树、params 调参面板、logos logo 墙、material 材质 / 灯光对比。
 */
import { clamp01, cueTimes, easeInOut, easeOut, easeOutBack, esc, fx, icon, lerp, logoUrl, LOGO_NAMES, mk, pop, rise, seg, slideX } from './aitutorial-util.js'

export const CSS_B = `
.at-dg{position:absolute;inset:0}
.at-dg-h{position:absolute;left:0;right:0;top:0;text-align:center}
.at-dg-svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.at-dg-svg path{fill:none;stroke:var(--link);stroke-width:0.34;stroke-linecap:round;stroke-linejoin:round}
.at-dg-svg path.head{fill:var(--link);stroke:none}
.at-dg-svg path.track{stroke:var(--line);stroke-width:0.34}
.at-dg-svg circle{fill:var(--dot)}
.at-dg-svg circle.port{fill:var(--panel);stroke:var(--link);stroke-width:0.3}
.at-node{position:absolute;width:34rem;padding:2.6rem 2.8rem;display:flex;align-items:center;gap:2.2rem;transform-origin:center}
.at-node .at-ico{width:6.4rem;height:6.4rem;padding:1.4rem;border-radius:1.8rem;color:#fff;background:linear-gradient(135deg,var(--accent),var(--accent2))}
.at-node-l{font:800 3.9rem/1.15 'ATInter','ATSans';color:var(--text)}
.at-node-s{font:500 2.6rem/1.35 'ATSans';color:var(--muted);margin-top:.8rem}
.at-node.hot{border-color:color-mix(in srgb,var(--accent) 70%,transparent);box-shadow:0 0 0 .2rem color-mix(in srgb,var(--accent) 45%,transparent),0 3rem 8rem var(--shadow)}
.at-dg-op{position:absolute;font:900 7rem/1 'ATInter';color:var(--accent);transform:translate(-50%,-50%)}

.at-flow{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center}
.at-flow-h{text-align:center;margin-bottom:7rem}
.at-flow-row{position:relative;display:flex;justify-content:space-between;padding:0 2rem}
.at-flow-line{position:absolute;left:var(--l);right:var(--l);top:5.6rem;height:.5rem;border-radius:1rem;background:var(--line)}
.at-flow-line i{display:block;height:100%;width:0;border-radius:1rem;background:linear-gradient(90deg,var(--accent),var(--accent2))}
.at-flow-step{position:relative;flex:1;display:flex;flex-direction:column;align-items:center;text-align:center;min-width:0}
.at-flow-dot{width:11.2rem;height:11.2rem;border-radius:50%;display:flex;align-items:center;justify-content:center;font:900 4rem/1 'ATInter';color:var(--muted);
  background:var(--panel2);border:.3rem solid var(--line);position:relative;z-index:1}
.at-flow-dot .at-ico{width:5rem;height:5rem}
.at-flow-step.past .at-flow-dot{color:#fff;background:color-mix(in srgb,var(--accent) 55%,var(--panel2));border-color:transparent}
.at-flow-step.cur .at-flow-dot{color:#fff;background:linear-gradient(135deg,var(--accent),var(--accent2));border-color:transparent;
  box-shadow:0 0 0 1.1rem color-mix(in srgb,var(--accent) 22%,transparent),0 1.5rem 4rem color-mix(in srgb,var(--accent) 45%,transparent)}
.at-flow-l{font:800 3.5rem/1.25 'ATSans';color:var(--text);margin-top:2.6rem;padding:0 .6rem}
.at-flow-s{font:500 2.6rem/1.35 'ATSans';color:var(--muted);margin-top:.9rem}
.at-flow-step.cur .at-flow-l{color:var(--accent)}

.at-tl{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;padding:0 4rem}
.at-tl-h{display:flex;align-items:baseline;justify-content:space-between;margin-bottom:6rem}
.at-tl-time{font:800 4.6rem/1 'ATMono';color:var(--accent);font-variant-numeric:tabular-nums}
.at-tl-track{position:relative;height:13rem}
.at-tl-seg{position:absolute;top:0;height:100%;border-radius:1.6rem;display:flex;align-items:center;justify-content:center;padding:0 1rem;
  font:800 3rem/1.2 'ATSans';color:#fff;text-align:center;overflow:hidden;border:1px solid rgba(255,255,255,.12)}
.at-tl-seg.dim{filter:saturate(.35) brightness(.55)}
.at-tl-seg.hot{box-shadow:0 0 0 .3rem var(--hot-ring),0 2rem 5rem var(--shadow);z-index:2}
.at-light .at-tl-seg.dim{filter:saturate(.25) brightness(1.25) opacity(.55)}
.at-tl-ruler{position:relative;height:5rem;margin-top:2rem}
.at-tl-tick{position:absolute;top:0;width:1px;height:1.6rem;background:var(--dim)}
.at-tl-tick b{position:absolute;top:2.2rem;left:50%;transform:translateX(-50%);font:600 2.4rem/1 'ATMono';color:var(--muted);white-space:nowrap}
.at-tl-head{position:absolute;top:-3rem;bottom:-7rem;width:.36rem;margin-left:-.18rem;background:var(--ink);border-radius:1rem;z-index:3;box-shadow:0 0 2rem var(--ghost)}
.at-tl-head::before{content:'';position:absolute;left:50%;top:-1.2rem;width:2.6rem;height:2.6rem;margin-left:-1.3rem;border-radius:.6rem;background:var(--ink);transform:rotate(45deg)}

.at-files{position:relative;width:110rem;max-width:100%}
.at-files .at-card{padding:3.6rem 4rem}
.at-files-h{display:flex;align-items:center;gap:1.6rem;font:800 3.2rem/1 'ATMono';color:var(--text);padding-bottom:2.4rem;border-bottom:1px solid var(--line);margin-bottom:1.6rem}
.at-files-h .at-ico{width:4rem;height:4rem;color:var(--amber)}
.at-file{display:flex;align-items:center;gap:1.6rem;padding:1.3rem 1.6rem;border-radius:1.2rem;font:600 3.4rem/1 'ATMono';color:var(--text)}
.at-file .at-ico{width:3.6rem;height:3.6rem;color:var(--muted)}
.at-file.dir .at-ico{color:var(--amber)}
.at-file.hl{background:color-mix(in srgb,var(--accent) 16%,transparent);box-shadow:inset 0 0 0 .2rem color-mix(in srgb,var(--accent) 55%,transparent)}
.at-file-note{margin-left:auto;font:600 2.7rem/1 'ATSans';color:var(--accent);padding:.9rem 1.4rem;border-radius:99rem;background:color-mix(in srgb,var(--accent) 14%,transparent)}

.at-params{position:relative;width:106rem;max-width:100%}
.at-params .at-card{padding:0;overflow:hidden}
.at-params-bar{display:flex;align-items:center;justify-content:space-between;padding:2.2rem 3.2rem;background:var(--soft);border-bottom:1px solid var(--line);font:800 2.8rem/1 'ATSans';color:var(--text)}
.at-params-bar span{font:600 2rem/1 'ATMono';color:var(--muted)}
.at-param{display:flex;align-items:center;gap:3rem;padding:2.6rem 3.2rem;border-bottom:1px solid var(--line)}
.at-param:last-child{border-bottom:0}
.at-param-n{width:24rem;font:700 3.5rem/1.2 'ATSans';color:var(--text);flex:none}
.at-param-track{flex:1;height:1.2rem;border-radius:1rem;background:var(--soft2);position:relative}
.at-param-track i{position:absolute;left:0;top:0;bottom:0;border-radius:1rem;background:linear-gradient(90deg,var(--accent),var(--accent2))}
.at-param-track b{position:absolute;top:50%;width:3.4rem;height:3.4rem;margin:-1.7rem 0 0 -1.7rem;border-radius:50%;background:#fff;box-shadow:0 .4rem 1.2rem var(--shadow),0 0 0 .3rem color-mix(in srgb,var(--accent) 60%,transparent)}
.at-param-v{width:15rem;text-align:right;font:700 3.5rem/1 'ATMono';color:var(--accent);font-variant-numeric:tabular-nums;flex:none}
.at-param-text{flex:1;font:700 3.5rem/1.2 'ATSans';color:var(--accent)}
.at-param.hot{background:color-mix(in srgb,var(--accent) 8%,transparent)}

.at-logos{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center}
.at-logos-h{display:flex;align-items:baseline;gap:2.4rem;margin-bottom:3.8rem}
.at-logos-grid{display:grid;grid-template-columns:repeat(var(--cols,8),1fr);gap:1.8rem}
.at-logo{aspect-ratio:1/1;border-radius:2rem;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1.2rem;padding:1.4rem}
.at-logo img{width:46%;height:46%;object-fit:contain}
.at-logo span{font:600 2.2rem/1.1 'ATInter','ATSans';color:var(--muted);text-align:center;white-space:nowrap}

.at-mat{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center}
.at-mat-h{text-align:center;margin-bottom:4rem}
.at-mat-row{display:flex;gap:4rem;justify-content:center}
.at-mat-card{width:62rem;padding:0;overflow:hidden}
.at-mat-card canvas{display:block;width:100%;height:auto}
.at-mat-name{font:800 3.8rem/1 'ATSans';color:var(--text);padding:2.8rem 3.2rem 1.6rem}
.at-mat-props{padding:0 3.2rem 3rem;display:flex;gap:1.2rem;flex-wrap:wrap}
.at-mat-prop{font:600 2.6rem/1 'ATMono';padding:1rem 1.4rem;border-radius:1rem;background:var(--soft);color:var(--muted)}
.at-mat-prop b{color:var(--text);font-weight:700;margin-left:.6rem}
.at-portrait .at-mat-row{flex-direction:column;align-items:center;gap:2.4rem}
.at-portrait .at-flow-row{flex-wrap:wrap;row-gap:4rem}
`

const PALETTE = ['#ff3b6b', '#7c5cff', '#4f8cff', '#22d3ee', '#34d399', '#fbbf24', '#f97316']

// ── 关系图 ───────────────────────────────────────────────────────────
function layoutNodes(kind, nodes, links, W, H, land) {
  const n = nodes.length
  const pos = {}
  const cx = W / 2
  const cy = H / 2 + 3
  if (kind === 'pair' && n >= 3) {
    pos[nodes[0].id] = [cx - (land ? 44 : 22), cy - (land ? 14 : 20)]
    pos[nodes[1].id] = [cx - (land ? 44 : 22), cy + (land ? 18 : 2)]
    pos[nodes[2].id] = [cx + (land ? 40 : 18), cy + 2]
    if (!land) pos[nodes[2].id] = [cx, cy + 28]
    return pos
  }
  if (kind === 'sum') {
    const gap = land ? 54 : 0
    nodes.forEach((nd, i) => (pos[nd.id] = land ? [cx + (i - (n - 1) / 2) * gap, cy] : [cx, cy - 26 + i * 22]))
    return pos
  }
  if (kind === 'tree') {
    const depth = {}
    const kids = {}
    for (const [a, b] of links) (kids[a] = kids[a] || []).push(b)
    const hasParent = new Set(links.map((l) => l[1]))
    const roots = nodes.filter((nd) => !hasParent.has(nd.id)).map((nd) => nd.id)
    const queue = roots.map((r) => [r, 0])
    while (queue.length) {
      const [id, d] = queue.shift()
      if (depth[id] !== undefined) continue
      depth[id] = d
      for (const k of kids[id] || []) queue.push([k, d + 1])
    }
    const cols = {}
    for (const nd of nodes) (cols[depth[nd.id] || 0] = cols[depth[nd.id] || 0] || []).push(nd.id)
    const nc = Object.keys(cols).length
    Object.entries(cols).forEach(([d, ids]) => {
      ids.forEach((id, k) => {
        const x = land ? cx + (Number(d) - (nc - 1) / 2) * 44 : cx + (k - (ids.length - 1) / 2) * 30
        const y = land ? cy + (k - (ids.length - 1) / 2) * 21 : cy + (Number(d) - (nc - 1) / 2) * 22
        pos[id] = [x, y]
      })
    })
    return pos
  }
  if (kind === 'hub' && n >= 2) {
    pos[nodes[0].id] = [cx, cy]
    const rest = nodes.slice(1)
    rest.forEach((nd, i) => {
      const a = -Math.PI / 2 + (i / rest.length) * Math.PI * 2 + Math.PI / rest.length
      pos[nd.id] = [cx + Math.cos(a) * (land ? 48 : 26), cy + Math.sin(a) * (land ? 21 : 30)]
    })
    return pos
  }
  // chain：一排
  const gap = land ? Math.min(46, (W - 20) / Math.max(1, n - 1)) : 0
  nodes.forEach((nd, i) => (pos[nd.id] = land ? [cx + (i - (n - 1) / 2) * gap, cy] : [cx, cy - ((n - 1) / 2) * 17 + i * 17]))
  return pos
}

/**
 * 连线（单位 rem，R = 每张卡片的外框）：
 * - 左右排的（树、链、并列）：从卡片右边中点出发、直角折线（转角是圆角）进到下一张卡片左边中点。
 *   一个父节点连几个子节点时共用一根竖干线（干线在两列中间），几个父节点连一个子节点时在子节点那边合流，像组织架构图；
 * - 上下排的（竖屏）：从下边中点到上边中点，同样走折线；
 * - 中心发散（hub）：两张卡片中心连直线，线头截在卡片边上。
 * 箭头是实心小三角，线在箭头根部收住（不戳出箭头尖）。
 */
function buildLinks(svg, links, R, kind) {
  const NS = 'http://www.w3.org/2000/svg'
  const HEAD = 1.7
  const kidsOf = {}
  const parentsOf = {}
  for (const [a, b] of links) {
    ; (kidsOf[a] = kidsOf[a] || []).push(b)
      ; (parentsOf[b] = parentsOf[b] || []).push(a)
  }
  const out = []
  links.forEach(([a, b], idx) => {
    const A = R[a]
    const B = R[b]
    if (!A || !B) return
    let d
    let end
    let ang
    let start
    if (kind === 'hub') {
      // 两个中心的连线，截到各自的外框上
      const clip = (r, dx, dy) => {
        const hw = (r.r - r.l) / 2 + 0.6
        const hh = (r.b - r.t) / 2 + 0.6
        const k = Math.min(Math.abs(dx) > 1e-6 ? hw / Math.abs(dx) : Infinity, Math.abs(dy) > 1e-6 ? hh / Math.abs(dy) : Infinity)
        return [r.cx + dx * k, r.cy + dy * k]
      }
      const dx = B.cx - A.cx
      const dy = B.cy - A.cy
      const len = Math.hypot(dx, dy) || 1
      start = clip(A, dx / len, dy / len)
      const tip = clip(B, -dx / len, -dy / len)
      end = tip
      ang = (Math.atan2(dy, dx) * 180) / Math.PI
      const base = [tip[0] - (dx / len) * HEAD, tip[1] - (dy / len) * HEAD]
      d = `M${start[0].toFixed(2)},${start[1].toFixed(2)} L${base[0].toFixed(2)},${base[1].toFixed(2)}`
    } else {
      const horiz = B.l >= A.r - 0.5 || B.r <= A.l + 0.5
      if (horiz) {
        const right = B.l >= A.r - 0.5
        const sx = right ? A.r + 0.4 : A.l - 0.4
        const ex = right ? B.l - 0.5 : B.r + 0.5
        // 干线：一父多子 → 跟着父节点（两列正中）；多父一子 → 跟着子节点
        let trunk
        if ((parentsOf[b] || []).length > 1) {
          const ps = parentsOf[b].map((id) => R[id]).filter(Boolean)
          const near = right ? Math.max(...ps.map((r) => r.r)) : Math.min(...ps.map((r) => r.l))
          trunk = (near + ex) / 2
        } else {
          const ks = (kidsOf[a] || []).map((id) => R[id]).filter(Boolean)
          const near = right ? Math.min(...ks.map((r) => r.l)) : Math.max(...ks.map((r) => r.r))
          trunk = (sx + near) / 2
        }
        const y0 = A.cy
        const y1 = B.cy
        start = [sx, y0]
        end = [ex, y1]
        ang = right ? 0 : 180
        const ex2 = right ? ex - HEAD : ex + HEAD
        const dy = y1 - y0
        if (Math.abs(dy) < 0.6) d = `M${sx.toFixed(2)},${y0.toFixed(2)} L${ex2.toFixed(2)},${y1.toFixed(2)}`
        else {
          const r = Math.min(2.4, Math.abs(dy) / 2, Math.abs(trunk - sx) * 0.9, Math.abs(ex2 - trunk) * 0.9)
          const sy = Math.sign(dy)
          const sxd = right ? 1 : -1
          d =
            `M${sx.toFixed(2)},${y0.toFixed(2)} L${(trunk - sxd * r).toFixed(2)},${y0.toFixed(2)} ` +
            `Q${trunk.toFixed(2)},${y0.toFixed(2)} ${trunk.toFixed(2)},${(y0 + sy * r).toFixed(2)} ` +
            `L${trunk.toFixed(2)},${(y1 - sy * r).toFixed(2)} ` +
            `Q${trunk.toFixed(2)},${y1.toFixed(2)} ${(trunk + sxd * r).toFixed(2)},${y1.toFixed(2)} L${ex2.toFixed(2)},${y1.toFixed(2)}`
        }
      } else {
        const down = B.t >= A.b - 0.5
        const sy = down ? A.b + 0.4 : A.t - 0.4
        const ey = down ? B.t - 0.5 : B.b + 0.5
        const ey2 = down ? ey - HEAD : ey + HEAD
        const ks = (kidsOf[a] || []).map((id) => R[id]).filter(Boolean)
        const near = down ? Math.min(...ks.map((r) => r.t)) : Math.max(...ks.map((r) => r.b))
        const trunk = (sy + near) / 2
        const x0 = A.cx
        const x1 = B.cx
        start = [x0, sy]
        end = [x1, ey]
        ang = down ? 90 : -90
        const dx = x1 - x0
        if (Math.abs(dx) < 0.6) d = `M${x0.toFixed(2)},${sy.toFixed(2)} L${x1.toFixed(2)},${ey2.toFixed(2)}`
        else {
          const r = Math.min(2.4, Math.abs(dx) / 2, Math.abs(trunk - sy) * 0.9, Math.abs(ey2 - trunk) * 0.9)
          const sx = Math.sign(dx)
          const syd = down ? 1 : -1
          d =
            `M${x0.toFixed(2)},${sy.toFixed(2)} L${x0.toFixed(2)},${(trunk - syd * r).toFixed(2)} ` +
            `Q${x0.toFixed(2)},${trunk.toFixed(2)} ${(x0 + sx * r).toFixed(2)},${trunk.toFixed(2)} ` +
            `L${(x1 - sx * r).toFixed(2)},${trunk.toFixed(2)} ` +
            `Q${x1.toFixed(2)},${trunk.toFixed(2)} ${x1.toFixed(2)},${(trunk + syd * r).toFixed(2)} L${x1.toFixed(2)},${ey2.toFixed(2)}`
        }
      }
    }
    const path = document.createElementNS(NS, 'path')
    path.setAttribute('d', d)
    svg.appendChild(path)
    // 箭头：以尖为原点、朝 +x 的实心三角，update 里平移 / 旋转到线头
    const head = document.createElementNS(NS, 'path')
    head.setAttribute('class', 'head')
    head.setAttribute('d', `M0,0 L${-HEAD - 0.3},${-HEAD * 0.62} Q${-HEAD * 0.85},0 ${-HEAD - 0.3},${HEAD * 0.62} Z`)
    svg.appendChild(head)
    const port = document.createElementNS(NS, 'circle')
    port.setAttribute('class', 'port')
    port.setAttribute('r', '0.55')
    port.setAttribute('cx', start[0].toFixed(2))
    port.setAttribute('cy', start[1].toFixed(2))
    svg.appendChild(port)
    const dot = document.createElementNS(NS, 'circle')
    dot.setAttribute('r', '0.62')
    svg.appendChild(dot)
    const len = path.getTotalLength ? path.getTotalLength() : 40
    path.style.strokeDasharray = `${len}`
    out.push({ a, b, path, head, port, dot, len, end, ang, phase: (idx * 0.37) % 1 })
  })
  return out
}

function diagramDemo(el, p, ctx) {
  const box = mk('div', 'at-dg', el)
  mk('div', 'at-h at-dg-h', box, esc(p.title || ''))
  const W = ctx.land ? 156 : 90
  const H = ctx.land ? 70 : 120
  const nodes = (p.nodes || []).map((nd, i) => ({ id: nd.id || `n${i}`, ...nd }))
  const links = (p.links || []).filter((l) => Array.isArray(l) && l.length >= 2)
  const kind = p.layout || 'chain'
  const pos = layoutNodes(kind, nodes, links, W, H, ctx.land)
  const NS = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('class', 'at-dg-svg')
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`)
  box.appendChild(svg)
  // 卡片宽：一排四个以上的链窄一点；并列 / 相加 / 中心发散的卡片少，宽一点（副标题一行放得下）
  const nodeW = kind === 'chain' && nodes.length >= 4 ? 32 : kind === 'sum' ? 40 : ['pair', 'hub'].includes(kind) ? 42 : kind === 'tree' ? 34 : 36
  const els = {}
  for (const nd of nodes) {
    const e = mk('div', 'at-card at-node', box)
    e.style.width = `${nodeW}rem`
    icon(nd.icon || 'cube', '', e)
    const t = mk('div', '', e)
    mk('div', 'at-node-l', t, esc(nd.label || ''))
    if (nd.sub) mk('div', 'at-node-s', t, esc(nd.sub))
    const [x, y] = pos[nd.id] || [W / 2, H / 2]
    e.style.left = `${x - nodeW / 2}rem`
    e.style.top = `${y - 7}rem`
    els[nd.id] = e
  }
  const ops = []
  if (kind === 'sum') {
    for (let i = 0; i + 1 < nodes.length; i += 1) {
      const a = pos[nodes[i].id]
      const b = pos[nodes[i + 1].id]
      const o = mk('div', 'at-dg-op', box, i === nodes.length - 2 ? '=' : '+')
      o.style.left = `${(a[0] + b[0]) / 2}rem`
      o.style.top = `${(a[1] + b[1]) / 2}rem`
      ops.push(o)
    }
  }
  // 连线：等卡片排好版（第一次 update，镜头已经 display）按卡片的真实外框算 —— 不能按估的卡片高度算，
  // 卡片有没有副标题高度差好几 rem，估的话线头会扎进卡片里、几条线挤在一个点上
  let paths = null
  const layoutLinks = () => {
    const bw = box.clientWidth
    const bh = box.clientHeight
    if (!bw || !bh) return false
    const u = ctx.u
    svg.setAttribute('viewBox', `0 0 ${(bw / u).toFixed(3)} ${(bh / u).toFixed(3)}`)
    const R = {}
    for (const nd of nodes) {
      const e = els[nd.id]
      const x = e.offsetLeft / u
      const y = e.offsetTop / u
      const w = e.offsetWidth / u
      const h = e.offsetHeight / u
      R[nd.id] = { l: x, t: y, r: x + w, b: y + h, cx: x + w / 2, cy: y + h / 2 }
    }
    paths = kind === 'sum' ? [] : buildLinks(svg, links, R, kind)
    return true
  }
  const order = nodes.map((nd) => nd.id)
  return {
    update(lt, d) {
      if (!paths && !layoutLinks()) return
      const at = cueTimes(order.length, ctx.cues, d, 0.35, 0.5, 0.3)
      const when = {}
      order.forEach((id, i) => (when[id] = at[i]))
      for (const id of order) {
        const k = seg(lt, when[id], when[id] + 0.5)
        pop(els[id], k)
        const last = order[order.length - 1]
        els[id].classList.toggle('hot', id === last && lt > when[id] + 0.4)
      }
      ops.forEach((o, i) => pop(o, seg(lt, at[i + 1] - 0.1, at[i + 1] + 0.3)))
      for (const L of paths) {
        const t0 = Math.max(when[L.a] ?? 0, when[L.b] ?? 0) - 0.1
        const k = easeInOut(seg(lt, t0, t0 + 0.6))
        L.path.style.strokeDashoffset = fx(L.len * (1 - k))
        L.path.style.opacity = k > 0 ? '1' : '0'
        L.port.style.opacity = fx(seg(lt, t0, t0 + 0.15))
        const hk = seg(lt, t0 + 0.5, t0 + 0.7)
        L.head.style.opacity = fx(hk)
        L.head.setAttribute('transform', `translate(${fx(L.end[0])} ${fx(L.end[1])}) rotate(${L.ang}) scale(${fx(0.4 + 0.6 * easeOutBack(hk, 2))})`)
        // 一个亮点沿线一直在流（从起点流到箭头）
        if (k >= 1 && L.path.getPointAtLength) {
          const u = ((lt - t0 - 0.6) * 0.5 + L.phase) % 1
          const pt = L.path.getPointAtLength(u * L.len)
          L.dot.setAttribute('cx', fx(pt.x))
          L.dot.setAttribute('cy', fx(pt.y))
          L.dot.style.opacity = fx(Math.sin(u * Math.PI))
        } else L.dot.style.opacity = '0'
      }
    },
    sfx(add) {
      cueTimes(order.length, ctx.cues, ctx.shot.d, 0.35, 0.5, 0.3).forEach((t) => add('pop', t, -21))
    }
  }
}

// ── 步骤流程 ─────────────────────────────────────────────────────────
function flowDemo(el, p, ctx) {
  const box = mk('div', 'at-flow', el)
  mk('div', 'at-h at-flow-h', box, esc(p.title || ''))
  const row = mk('div', 'at-flow-row', box)
  const steps = (p.steps || []).map((x) => (typeof x === 'string' ? { label: x } : x))
  const n = Math.max(1, steps.length)
  const line = mk('div', 'at-flow-line', row)
  line.style.setProperty('--l', `${100 / n / 2}%`)
  const fill = mk('i', '', line)
  const els = steps.map((s, i) => {
    const e = mk('div', 'at-flow-step', row)
    const dot = mk('div', 'at-flow-dot', e)
    if (s.icon) icon(s.icon, '', dot)
    else dot.textContent = String(i + 1)
    const l = mk('div', 'at-flow-l', e, esc(s.label || ''))
    if (s.sub) mk('div', 'at-flow-s', e, esc(s.sub))
    if (n >= 7) l.style.fontSize = '2.6rem'
    return e
  })
  return {
    update(lt, d) {
      const at = cueTimes(n, ctx.cues, d, 0.4, 0.75, 0.22)
      let cur = -1
      els.forEach((e, i) => {
        rise(e, seg(lt, 0.05 + i * 0.08, 0.45 + i * 0.08), 2)
        if (lt >= at[i]) cur = i
      })
      els.forEach((e, i) => {
        e.classList.toggle('cur', i === cur)
        e.classList.toggle('past', i < cur)
      })
      // 进度线：走到当前那一步
      const prev = cur < 0 ? 0 : cur
      const k = cur < 0 ? 0 : easeOut(seg(lt, at[cur], at[cur] + 0.4))
      const frac = n <= 1 ? 1 : (Math.max(0, prev - 1) + (prev === 0 ? 0 : k)) / (n - 1)
      fill.style.width = `${fx(clamp01(frac) * 100, 2)}%`
    },
    sfx(add) {
      cueTimes(n, ctx.cues, ctx.shot.d, 0.4, 0.75, 0.22).forEach((t) => add('tap', t, -20))
    }
  }
}

// ── 动画时间轴 ───────────────────────────────────────────────────────
function timelineDemo(el, p, ctx) {
  const box = mk('div', 'at-tl', el)
  const head = mk('div', 'at-tl-h', box)
  mk('div', 'at-h', head, esc(p.title || ''))
  const time = mk('div', 'at-tl-time', head, '0.0s')
  const track = mk('div', 'at-tl-track', box)
  const total = Number(p.total) || 10
  const segs = (p.segs || []).map((s, i) => {
    const e = mk('div', 'at-tl-seg', track, esc(s.label || ''))
    e.style.left = `${(s.t0 / total) * 100}%`
    e.style.width = `calc(${((s.t1 - s.t0) / total) * 100}% - .6rem)`
    e.style.background = `linear-gradient(180deg, ${PALETTE[i % PALETTE.length]}, color-mix(in srgb, ${PALETTE[i % PALETTE.length]} 70%, #000))`
    if ((s.t1 - s.t0) / total < 0.06) e.style.fontSize = '0'
    return { e, ...s }
  })
  const ruler = mk('div', 'at-tl-ruler', box)
  const step = total > 12 ? 2 : 1
  for (let s = 0; s <= total + 1e-6; s += step) {
    const tk = mk('div', 'at-tl-tick', ruler, `<b>${s}s</b>`)
    tk.style.left = `${(s / total) * 100}%`
  }
  const ph = mk('div', 'at-tl-head', track)
  const focus = Number.isFinite(Number(p.focus)) ? Number(p.focus) : -1
  return {
    group: 'timeline',
    update(lt, d) {
      segs.forEach((s, i) => rise(s.e, seg(lt, 0.1 + i * 0.1, 0.5 + i * 0.1), 1.6))
      // 播放头：focus ≥ 0 停在那一段里慢慢走，否则从头扫到尾
      let tt
      if (focus >= 0 && segs[focus]) tt = lerp(segs[focus].t0, segs[focus].t1, clamp01((lt - 0.3) / Math.max(0.5, d - 0.6)))
      else tt = total * easeInOut(clamp01((lt - 0.6) / Math.max(0.8, d - 1)))
      ph.style.left = `${fx((tt / total) * 100, 3)}%`
      ph.style.opacity = fx(seg(lt, 0.4, 0.7))
      time.textContent = `${tt.toFixed(1)}s`
      segs.forEach((s, i) => {
        const inside = tt >= s.t0 && tt < s.t1 + (i === segs.length - 1 ? 0.01 : 0)
        s.e.classList.toggle('hot', inside && lt > 0.6)
        s.e.classList.toggle('dim', focus >= 0 ? i !== focus : false)
      })
    }
  }
}

// ── 文件树 ───────────────────────────────────────────────────────────
function filesDemo(el, p, ctx) {
  const wrap = mk('div', 'at-files', el)
  const card = mk('div', 'at-card', wrap)
  const h = mk('div', 'at-files-h', card)
  icon('folder', '', h)
  mk('span', '', h, esc(p.title || ''))
  const items = (p.items || []).map((x) => (typeof x === 'string' ? { path: x } : x))
  const els = items.map((it) => {
    const path = String(it.path || '')
    const dir = /\/$/.test(path)
    const depth = (path.replace(/\/$/, '').match(/\//g) || []).length
    const e = mk('div', `at-file${dir ? ' dir' : ''}${it.hl ? ' hl' : ''}`, card)
    e.style.paddingLeft = `${1.6 + depth * 4.4}rem`
    icon(dir ? 'folder' : /\.(js|ts|json|html|css)$/.test(path) ? 'file-code' : 'file', '', e)
    mk('span', '', e, esc(path.split('/').filter(Boolean).pop() + (dir ? '/' : '')))
    if (it.note) mk('span', 'at-file-note', e, esc(it.note))
    return e
  })
  return {
    update(lt, d) {
      rise(card, seg(lt, 0, 0.45), 2)
      const at = cueTimes(els.length, ctx.cues, d, 0.3, 0.45, 0.14)
      els.forEach((e, i) => slideX(e, seg(lt, at[i], at[i] + 0.35), 2.4))
    }
  }
}

// ── 调参面板 ─────────────────────────────────────────────────────────
function paramsDemo(el, p, ctx) {
  const wrap = mk('div', 'at-params', el)
  const card = mk('div', 'at-card', wrap)
  const bar = mk('div', 'at-params-bar', card, `${esc(p.title || 'Controls')}<span>lil-gui</span>`)
  const rows = (p.items || []).map((it) => {
    const r = mk('div', 'at-param', card)
    mk('div', 'at-param-n', r, esc(it.name || ''))
    if (it.text != null) {
      mk('div', 'at-param-text', r, esc(it.text))
      return { r, it }
    }
    const tr = mk('div', 'at-param-track', r)
    const fill = mk('i', '', tr)
    const knob = mk('b', '', tr)
    const v = mk('div', 'at-param-v', r)
    return { r, it, fill, knob, v }
  })
  return {
    update(lt, d) {
      rise(card, seg(lt, 0, 0.45), 2)
      const at = cueTimes(rows.length, ctx.cues, d, 0.6, 0.6, 0.45)
      rows.forEach((x, i) => {
        slideX(x.r, seg(lt, 0.15 + i * 0.1, 0.5 + i * 0.1), 2)
        if (!x.fill) return
        const { min = 0, max = 1 } = x.it
        const from = x.it.from != null ? Number(x.it.from) : min
        const to = Number(x.it.to)
        const k = easeInOut(seg(lt, at[i], at[i] + 0.9))
        const val = lerp(from, to, k)
        const f = clamp01((val - min) / Math.max(1e-9, max - min))
        x.fill.style.width = `${fx(f * 100, 2)}%`
        x.knob.style.left = `${fx(f * 100, 2)}%`
        const dec = Math.abs(max - min) <= 1 ? 2 : Math.abs(max - min) <= 20 ? 1 : 0
        x.v.textContent = `${val.toFixed(dec)}${x.it.unit || ''}`
        x.r.classList.toggle('hot', lt >= at[i] && lt < at[i] + 1.1)
      })
    }
  }
}

// ── logo 墙 ──────────────────────────────────────────────────────────
function logosDemo(el, p, ctx) {
  const box = mk('div', 'at-logos', el)
  const h = mk('div', 'at-logos-h', box)
  mk('div', 'at-h', h, esc(p.title || ''))
  if (p.sub) mk('div', 'at-sub', h, esc(p.sub))
  const grid = mk('div', 'at-logos-grid', box)
  const ids = (p.items || []).slice(0, 32)
  const cols = ctx.land ? (ids.length > 18 ? 8 : 6) : 4
  grid.style.setProperty('--cols', String(cols))
  const els = ids.map((id) => {
    const e = mk('div', 'at-card at-logo', grid)
    const img = mk('img', '', e)
    // 单色 logo：深色配色用白色版，浅色配色用原版（黑色）
    img.src = logoUrl(id, ctx.look === 'dark')
    mk('span', '', e, esc(LOGO_NAMES[id] || id))
    return e
  })
  return {
    update(lt) {
      els.forEach((e, i) => {
        const r = Math.floor(i / cols)
        const c = i % cols
        pop(e, seg(lt, 0.2 + (r + c) * 0.07, 0.6 + (r + c) * 0.07))
      })
    },
    sfx(add) {
      add('sparkle', 0.3, -18)
    }
  }
}

// ── 材质 / 灯光对比（画布画一个方块） ─────────────────────────────────
function drawCube(g, w, h, lit, k) {
  g.clearRect(0, 0, w, h)
  const bg = g.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, '#05060a')
  bg.addColorStop(1, '#0b0d14')
  g.fillStyle = bg
  g.fillRect(0, 0, w, h)
  const L = lit * k
  // 地面光圈
  if (L > 0) {
    const pool = g.createRadialGradient(w * 0.5, h * 0.74, 0, w * 0.5, h * 0.74, w * 0.42)
    pool.addColorStop(0, `rgba(240,232,220,${0.55 * L})`)
    pool.addColorStop(0.7, `rgba(200,190,175,${0.18 * L})`)
    pool.addColorStop(1, 'rgba(0,0,0,0)')
    g.save()
    g.translate(w * 0.5, h * 0.74)
    g.scale(1, 0.34)
    g.translate(-w * 0.5, -h * 0.74)
    g.fillStyle = pool
    g.fillRect(0, 0, w, h)
    g.restore()
    // 光柱
    const beam = g.createLinearGradient(w * 0.5, 0, w * 0.5, h * 0.75)
    beam.addColorStop(0, `rgba(255,248,236,${0.16 * L})`)
    beam.addColorStop(1, 'rgba(255,248,236,0)')
    g.fillStyle = beam
    g.beginPath()
    g.moveTo(w * 0.47, 0)
    g.lineTo(w * 0.53, 0)
    g.lineTo(w * 0.78, h * 0.78)
    g.lineTo(w * 0.22, h * 0.78)
    g.closePath()
    g.fill()
    // 影子
    g.fillStyle = `rgba(0,0,0,${0.5 * L})`
    g.beginPath()
    g.ellipse(w * 0.56, h * 0.75, w * 0.17, h * 0.045, 0, 0, Math.PI * 2)
    g.fill()
  }
  // 等轴方块
  const cx = w * 0.5
  const cy = h * 0.52
  const s = w * 0.15
  const top = [[cx, cy - s * 1.15], [cx + s, cy - s * 0.58], [cx, cy], [cx - s, cy - s * 0.58]]
  const left = [[cx - s, cy - s * 0.58], [cx, cy], [cx, cy + s * 1.15], [cx - s, cy + s * 0.58]]
  const right = [[cx, cy], [cx + s, cy - s * 0.58], [cx + s, cy + s * 0.58], [cx, cy + s * 1.15]]
  const face = (pts, c) => {
    g.fillStyle = c
    g.beginPath()
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
    g.closePath()
    g.fill()
  }
  const mix = (a, b) => Math.round(a + (b - a) * L)
  face(top, `rgb(${mix(14, 236)},${mix(14, 70)},${mix(18, 108)})`)
  face(left, `rgb(${mix(9, 150)},${mix(9, 34)},${mix(12, 64)})`)
  face(right, `rgb(${mix(7, 92)},${mix(7, 20)},${mix(10, 40)})`)
  if (L > 0.05) {
    g.strokeStyle = `rgba(255,255,255,${0.35 * L})`
    g.lineWidth = 2
    g.beginPath()
    g.moveTo(top[3][0], top[3][1])
    g.lineTo(top[0][0], top[0][1])
    g.lineTo(top[1][0], top[1][1])
    g.stroke()
  }
}
function materialDemo(el, p, ctx) {
  const box = mk('div', 'at-mat', el)
  mk('div', 'at-h at-mat-h', box, esc(p.title || ''))
  const row = mk('div', 'at-mat-row', box)
  const cards = (p.items || []).slice(0, 3).map((it) => {
    const c = mk('div', 'at-card at-mat-card', row)
    const cv = mk('canvas', '', c)
    cv.width = 640
    cv.height = 360
    mk('div', 'at-mat-name', c, esc(it.name || ''))
    const props = mk('div', 'at-mat-props', c)
    for (const [k, v] of it.props || []) mk('div', 'at-mat-prop', props, `${esc(k)}<b>${esc(v)}</b>`)
    return { c, g: cv.getContext('2d'), lit: it.kind === 'lit' ? 1 : 0 }
  })
  return {
    update(lt) {
      cards.forEach((x, i) => {
        rise(x.c, seg(lt, 0.1 + i * 0.3, 0.6 + i * 0.3), 2)
        const k = x.lit ? easeOut(seg(lt, 1.1 + i * 0.3, 1.7 + i * 0.3)) * (0.94 + 0.06 * Math.sin(lt * 9) * Math.exp(-(lt - 1.2) * 3)) : 0
        drawCube(x.g, 640, 360, x.lit, k)
      })
    },
    sfx(add) {
      add('switch-on', 1.15, -14)
    }
  }
}

export const DEMOS_B = {
  diagram: { build: diagramDemo },
  flow: { build: flowDemo },
  timeline: { build: timelineDemo },
  files: { build: filesDemo },
  params: { build: paramsDemo },
  logos: { build: logosDemo },
  material: { build: materialDemo }
}
