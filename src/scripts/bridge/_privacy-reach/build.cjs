// PRIVACY AND FREEDOM OF REACH — the presentation as one self-contained page.
//
//   node scripts/bridge/_privacy-reach/build.cjs [--out <file>]
//
// Main.dc.html is the design canvas source, kept verbatim so it can go back to
// the canvas unchanged. Its `/_blob/<id>` references are the canvas's uploaded
// copies of files that already live in this repo; here each one is inlined
// from the repo's own copy, so the page makes no request of any host, ours or
// anyone else's.
//
// The canvas runtime is replaced by a small one in the page: the template is
// expanded against `renderVals()` and then MORPHED into the live DOM rather
// than rebuilt, so CSS transitions (the pan between scenes, the ripple, the
// strike through the title) run, and the sparks keep their place in flight.
//
// The page scales its 1280x720 stage to the window, turned to landscape on a
// phone held upright, and goes full screen on the first touch. Keys: arrow down, page
// down or space for the next scene, arrow up or page up for the one before.
// `#play` walks the whole story on its own (used to record the video).
//
// Default output: <repo>/.tmp/privacy-reach/presentation.html (ignored).
// The publisher (../_privacy-reach-publish.cjs) calls build() directly.

const fs = require('fs')
const path = require('path')

const HERE = __dirname
const SRC = path.join(HERE, '..', '..', '..') // src/

const BLOBS = {
  '6c14c726c5c660a3b013db9766106075': ['hypercomb-dev/public/fonts/inter-latin.woff2', 'font/woff2'],
  '97f5510592f6b895e795c6129c25ce8c': ['hypercomb-shared/fonts/JetBrainsMono-Regular.woff2', 'font/woff2'],
  'ecc8f24f5090e5cd90134b638a7eade7': ['hypercomb-shared/fonts/JetBrainsMono-SemiBold.woff2', 'font/woff2'],
  '63827427f266df9661b3ae603b86726c': ['hypercomb-web/public/favicon.svg', 'image/svg+xml'],
  '29428a4165cefe05a616300d2af7c170': ['scripts/bridge/_privacy-reach/hex.svg', 'image/svg+xml'],
}

const dataUri = (id) => {
  const [rel, type] = BLOBS[id] || []
  if (!rel) throw new Error(`unknown canvas blob ${id}`)
  return `data:${type};base64,${fs.readFileSync(path.join(SRC, rel)).toString('base64')}`
}

const TITLE = 'Privacy and freedom of reach'
const DESCRIPTION = 'One server is one point of attack. When the network is durable, the message is durable: centralized, decentralized, and Hypercomb, side by side.'

// The runtime, as page source. Kept as a plain function so it reads as code.
function runtime() {
  const app = document.getElementById('app')
  const tpl = document.getElementById('tpl')

  const val = (p, sc) => {
    p = p.trim()
    if (p === 'true') return true
    if (p === 'false') return false
    return p.split('.').reduce((o, k) => (o == null ? undefined : o[k]), sc)
  }
  const interp = (t, sc) => t.replace(/\{\{([^}]+)\}\}/g, (m, p) => {
    const v = val(p, sc)
    return v == null ? '' : String(v)
  })

  function expand(n, sc, out) {
    if (n.nodeType === 3) { out.appendChild(document.createTextNode(interp(n.nodeValue, sc))); return }
    if (n.nodeType !== 1) return
    const tag = n.localName
    if (tag === 'sc-for') {
      const list = val(n.getAttribute('list').replace(/[{}]/g, ''), sc) || []
      const as = n.getAttribute('as')
      list.forEach((it, i) => {
        const s2 = Object.create(sc)
        s2[as] = it
        s2.$index = i
        n.childNodes.forEach((c) => expand(c, s2, out))
      })
      return
    }
    if (tag === 'sc-if') {
      if (val(n.getAttribute('value').replace(/[{}]/g, ''), sc)) n.childNodes.forEach((c) => expand(c, sc, out))
      return
    }
    const el = document.createElementNS(n.namespaceURI, n.namespaceURI.includes('xhtml') ? n.localName : n.tagName)
    for (const a of n.attributes) {
      const whole = a.value.match(/^\s*\{\{([^}]+)\}\}\s*$/)
      if (a.name.startsWith('on') && whole) {
        el.__on = el.__on || {}
        el.__on[a.name.slice(2).toLowerCase()] = val(whole[1], sc)
      } else if (whole) {
        const v = val(whole[1], sc)
        if (v !== false && v != null) el.setAttribute(a.name, String(v))
      } else {
        el.setAttribute(a.name, interp(a.value, sc))
      }
    }
    n.childNodes.forEach((c) => expand(c, sc, el))
    out.appendChild(el)
  }

  // Bring `a` (live) into line with `b` (freshly expanded), keeping every
  // element that can be kept so its transitions and animations carry on.
  function morph(a, b) {
    if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) { a.replaceWith(b); return }
    if (a.nodeType === 3) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return }
    if (a.nodeType !== 1) return
    for (const at of [...a.attributes]) if (!b.hasAttribute(at.name)) a.removeAttribute(at.name)
    for (const at of b.attributes) if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value)
    a.__on = b.__on
    children(a, b)
  }
  function children(a, b) {
    const next = [...b.childNodes]
    let cur = [...a.childNodes]
    next.forEach((nb, i) => { if (cur[i]) morph(cur[i], nb); else a.appendChild(nb) })
    cur = [...a.childNodes]
    for (let i = next.length; i < cur.length; i++) cur[i].remove()
  }

  class DCLogic {
    constructor(props) { this.props = props || {} }
    setState(x) { this.state = Object.assign({}, this.state, x); schedule() }
    forceUpdate() { schedule() }
  }
  window.DCLogic = DCLogic

  let queued = false
  function schedule() {
    if (queued) return
    queued = true
    queueMicrotask(() => { queued = false; render() })
  }
  let c
  function render() {
    const v = c.renderVals()
    const frag = document.createElement('div')
    tpl.content.childNodes.forEach((n) => expand(n, v, frag))
    children(app, frag)
  }

  app.addEventListener('click', (e) => {
    for (let n = e.target; n && n !== app; n = n.parentNode) {
      if (n.__on && n.__on.click) { n.__on.click(e); return }
    }
  })

  // ALWAYS LANDSCAPE (jwize 2026-12-19: "It should always be landscape and
  // needs to go full screen when you touch the screen first"). The 1280x720
  // stage is fitted to the window, letterboxed; a window taller than it is
  // wide (a phone held upright) gets the stage turned a quarter, so it plays
  // landscape however the phone is held.
  const stage = document.getElementById('stage')
  // Fixed, so the 1280px stage never widens a phone's layout; measured from
  // the layout box, not innerWidth, which a pinch or a zoom-out changes.
  const fit = () => {
    const w = document.documentElement.clientWidth, h = document.documentElement.clientHeight
    const upright = h > w
    const k = upright ? Math.min(h / 1280, w / 720) : Math.min(w / 1280, h / 720)
    stage.style.transform = `translate(-50%, -50%)${upright ? ' rotate(90deg)' : ''} scale(${k})`
  }
  addEventListener('resize', fit)
  addEventListener('orientationchange', fit)
  fit()
  requestAnimationFrame(fit)

  // The first TOUCH asks for full screen, then for the landscape lock where
  // the browser allows one (it needs full screen first). A mouse click never
  // does: on a desktop the page stays as it is. The touch still does what it
  // touched. Where neither is allowed (an iPhone, a frame without the
  // fullscreen permission), the quarter turn above keeps it landscape.
  const goFull = (e) => {
    if (e.pointerType === 'mouse') return
    removeEventListener('pointerdown', goFull, true)
    const root = document.documentElement
    const ask = root.requestFullscreen || root.webkitRequestFullscreen
    if (!ask || document.fullscreenElement || document.webkitFullscreenElement) return
    Promise.resolve(ask.call(root, { navigationUI: 'hide' }))
      .then(() => screen.orientation && screen.orientation.lock ? screen.orientation.lock('landscape') : null)
      .catch(() => {})
      .finally(fit)
  }
  addEventListener('pointerdown', goFull, true)

  return {
    start(Component) {
      c = new Component({})
      render()
      const scene = () => c.state.scene || 1
      const go = (n) => { const f = c.renderVals()['go' + n]; if (f) f() }
      addEventListener('keydown', (e) => {
        if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return
        if (['ArrowDown', 'PageDown', ' '].includes(e.key) && scene() < 3) { e.preventDefault(); go(scene() + 1) }
        if (['ArrowUp', 'PageUp'].includes(e.key) && scene() > 1) { e.preventDefault(); go(scene() - 1) }
      })
      let played = false
      const maybePlay = () => { if (location.hash === '#play' && !played) { played = true; play(c, go) } }
      addEventListener('hashchange', maybePlay)
      maybePlay()
    },
  }

  // The whole story, unattended: take the server down, bring it back,
  // decentralize, seize servers one at a time, then Hypercomb.
  function play(c, go) {
    const call = (name) => () => { const f = c.renderVals()[name]; if (f) f() }
    const steps = [
      [3200, call('toggleHub')],
      [3600, call('toggleHub')],
      [1800, () => go(2)],
      [3400, call('seizeNext')],
      [1500, call('seizeNext')],
      [1500, call('seizeNext')],
      [2600, call('seizeNext')],
      [1100, call('seizeNext')],
      [1100, call('seizeNext')],
      [1100, call('seizeNext')],
      [3600, () => go(3)],
    ]
    let t = 0
    steps.forEach(([wait, f]) => { t += wait; setTimeout(f, t) })
    // The last scene opens on the network and zooms in after 3.2 s; hold long enough to read the chain.
    setTimeout(() => document.documentElement.setAttribute('data-played', '1'), t + 12000)
  }
}

function build() {
  let s = fs.readFileSync(path.join(HERE, 'Main.dc.html'), 'utf8')
  s = s.replace(/\/_blob\/([0-9a-f]{32})/g, (m, id) => dataUri(id))
  const css = s.match(/<helmet>\s*<style>([\s\S]*?)<\/style>\s*<\/helmet>/)[1]
  const tpl = s.match(/<\/helmet>([\s\S]*?)<\/x-dc>/)[1]
  const js = s.match(/<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/)[1]
  const icon = dataUri('63827427f266df9661b3ae603b86726c')
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${TITLE} · Hypercomb</title>`,
    `<meta name="description" content="${DESCRIPTION}">`,
    `<link rel="icon" href="${icon}">`,
    '<style>',
    'html,body{margin:0;height:100%;background:#05060a;overflow:hidden}',
    '#stage{position:fixed;left:50%;top:50%;width:1280px;height:720px;transform-origin:50% 50%}',
    css,
    '</style>',
    '</head>',
    '<body>',
    '<div id="stage"><div id="app"></div></div>',
    `<template id="tpl">${tpl}</template>`,
    '<script>',
    `const __rt = (${runtime.toString()})();`,
    js,
    '__rt.start(Component);',
    '</script>',
    '</body>',
    '</html>',
  ].join('\n')
}

module.exports = { build, TITLE, DESCRIPTION }

if (require.main === module) {
  const i = process.argv.indexOf('--out')
  const out = i > 0 ? path.resolve(process.argv[i + 1]) : path.join(SRC, '..', '.tmp', 'privacy-reach', 'presentation.html')
  fs.mkdirSync(path.dirname(out), { recursive: true })
  const html = build()
  fs.writeFileSync(out, html)
  console.log(`${out} (${(html.length / 1024).toFixed(1)} KB)`)
}
